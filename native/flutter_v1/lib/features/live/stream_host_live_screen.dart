import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:stream_video_flutter/stream_video_flutter.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fameverse_live_backend.dart';
import 'native_live_components.dart';
import 'native_gift_receipt_gate.dart';
import 'native_live_profile_sheet.dart';
import 'native_live_rankings.dart';
import 'native_live_stage.dart';
import 'fv_host_viewer_arrival_tracker.dart';
import 'stream_live_shared.dart';
import 'fv_owner_broadcast_overlay.dart';

class NativeHostLiveScreen extends StatefulWidget {
  const NativeHostLiveScreen({
    required this.liveBackend,
    required this.identity,
    required this.room,
    required this.credentials,
    this.onGiftPressed,
    this.giftButtonEnabled = true,
    super.key,
  });

  final FameverseLiveBackend liveBackend;
  final FvIdentity identity;
  final FvLiveRoom room;
  final FvLiveCredentials credentials;
  final VoidCallback? onGiftPressed;
  final bool giftButtonEnabled;

  @override
  State<NativeHostLiveScreen> createState() => _NativeHostLiveScreenState();
}

class _NativeHostLiveScreenState extends State<NativeHostLiveScreen> {
  final TextEditingController _comment = TextEditingController();
  final List<FvLiveChatMessage> _chat = <FvLiveChatMessage>[];
  final List<Map<String, dynamic>> _cohostRequests = <Map<String, dynamic>>[];
  final List<FvGiftPlayback> _giftQueue = <FvGiftPlayback>[];
  final FvGiftReceiptGate _giftEventGate = FvGiftReceiptGate();
  final FvHostViewerArrivalTracker _arrivalTracker =
      FvHostViewerArrivalTracker();
  StreamSubscription<CallState>? _viewerJoinSubscription;
  int _joinSerial = 0;
  final Set<String> _cameraFallbackUsers = <String>{};
  final Map<String, Timer> _cameraFallbackTimers = <String, Timer>{};

  Call? _call;
  FvLiveActivitySession? _activity;
  Timer? _heartbeat;
  Timer? _tapRefresh;
  Timer? _giftTimer;
  Timer? _cohostGiftRefreshTimer;
  FvGiftPlayback? _giftPlayback;

  bool _connecting = true;
  bool _ending = false;
  bool _confirmingEnd = false;
  bool _ended = false;
  bool _micEnabled = true;
  bool _cameraEnabled = true;
  bool _flipCameraBusy = false;
  int _fameTaps = 0;
  int _gifterLevel = 1;
  int _giftSerial = 0;
  int? _cohostGiftCoins;
  String? _activeCohostUserId;
  String? _pendingInviteUserId;
  String? _error;

  @override
  void initState() {
    super.initState();
    _fameTaps = widget.room.fameTaps;
    unawaited(_connect());
  }

  Future<void> _connect() async {
    try {
      await StreamVideo.reset(disconnect: true);
      final client = StreamVideo(
        widget.credentials.apiKey,
        user: User.regular(
          userId: widget.credentials.userId,
          name: widget.room.host.displayName,
          image: widget.room.host.avatarUrl,
        ),
        userToken: widget.credentials.userToken,
        options: StreamVideoOptions(
          autoConnect: false,
          audioConfigurationPolicy:
              const AudioConfigurationPolicy.broadcaster(),
        ),
      );
      fvRequireSuccess(
        await client.connect(registerPushDevice: false),
        'Could not connect to Stream Video',
      );

      final call = client.makeCall(
        callType: StreamCallType.liveStream(),
        id: widget.credentials.callId,
      );
      _call = call;
      fvRequireSuccess(
        await call.getOrCreate(
          members: <MemberRequest>[
            MemberRequest(userId: widget.credentials.userId, role: 'host'),
          ],
        ),
        'Could not create the livestream',
      );
      fvRequireSuccess(
        call.setAudioBitrateProfile(SfuAudioBitrateProfile.voiceHighQuality),
        'Could not configure high-quality live audio',
      );
      fvRequireSuccess(
        await call.join(
          connectOptions: CallConnectOptions(
            camera: TrackOption.enabled(),
            microphone: TrackOption.enabled(),
            cameraFacingMode: FacingMode.user,
          ),
          hintHighScaleLivestreamPublisher: true,
        ),
        'Could not join the livestream',
      );
      fvRequireSuccess(await call.goLive(), 'Could not start the livestream');

      // Do not emit join messages for the initial Stream roster.
      _arrivalTracker.observe(
        call.state.value.callParticipants.map(
          (participant) => FvHostViewerIdentity(
            userId: participant.userId,
            displayName: participant.name,
          ),
        ),
        hostUserId: widget.identity.id,
      );
      _viewerJoinSubscription = call.state.valueStream.listen(
        _onViewerRosterChanged,
      );

      _activity = widget.liveBackend.openLiveActivity(
        roomId: widget.room.id,
        onComment: _receiveComment,
        onGift: _receiveGift,
        onCohost: (payload) => unawaited(_handleCohostEvent(payload)),
      );

      _heartbeat = Timer.periodic(const Duration(seconds: 15), (_) {
        unawaited(
          widget.liveBackend.heartbeatLiveRoom(
            roomId: widget.room.id,
            hostUserId: widget.identity.id,
          ),
        );
      });
      _tapRefresh = Timer.periodic(
        const Duration(seconds: 2),
        (_) => unawaited(_refreshTapTotal()),
      );

      if (mounted) setState(() => _connecting = false);

      try {
        final stats = await widget.liveBackend.loadGifterStats(
          widget.identity.id,
        );
        if (mounted) setState(() => _gifterLevel = stats.level);
      } catch (_) {}

      try {
        final taps = await widget.liveBackend.loadTapTotal(widget.room.id);
        if (mounted) setState(() => _fameTaps = taps);
      } catch (_) {}
    } catch (error) {
      await _markRoomEnded();
      await _disposeTransport();
      if (!mounted) return;
      setState(() {
        _connecting = false;
        _error =
            'Could not start the live broadcast. ${fvFriendlyError(error)}';
      });
    }
  }

  Future<void> _refreshTapTotal() async {
    try {
      final taps = await widget.liveBackend.loadTapTotal(widget.room.id);
      if (mounted && taps != _fameTaps) setState(() => _fameTaps = taps);
    } catch (_) {}
  }

  void _onViewerRosterChanged(CallState state) {
    if (!mounted || _ending || _ended) return;
    final arrivals = _arrivalTracker.observe(
      state.callParticipants.map(
        (participant) => FvHostViewerIdentity(
          userId: participant.userId,
          displayName: participant.name,
        ),
      ),
      hostUserId: widget.identity.id,
    );
    if (arrivals.isEmpty) return;
    setState(() {
      for (final arrival in arrivals) {
        final displayName = arrival.displayName.trim();
        _chat.add(
          FvLiveChatMessage(
            id: 'join-${widget.room.id}-${_joinSerial++}',
            user: displayName.isEmpty ? 'Fameverse viewer' : displayName,
            userId: arrival.userId,
            text: 'joined the Live',
            kind: 'join',
          ),
        );
      }
    });
  }

  void _receiveComment(Map<String, dynamic> payload) {
    final raw = (payload['text'] as String?)?.trim() ?? '';
    if (!mounted || raw.isEmpty) return;
    final text = raw.length > 160 ? raw.substring(0, 160) : raw;
    setState(() {
      _chat.add(
        FvLiveChatMessage(
          id:
              payload['id']?.toString() ??
              '${DateTime.now().microsecondsSinceEpoch}',
          user: (payload['user'] as String?) ?? 'Fameverse viewer',
          userId: payload['userId'] as String?,
          gifterLevel: (payload['gifterLevel'] as num?)?.toInt() ?? 1,
          text: text,
        ),
      );
    });
  }

  void _receiveGift(Map<String, dynamic> payload) {
    final gift = fvGiftById(payload['giftId'] as String?);
    if (!mounted || gift == null) return;
    if (!_giftEventGate.shouldRender(payload['id']?.toString())) return;
    final quantity = ((payload['quantity'] as num?)?.toInt() ?? 1).clamp(
      1,
      100000,
    );
    final sender = (payload['sender'] as String?) ?? 'Fameverse viewer';
    final level = (payload['gifterLevel'] as num?)?.toInt() ?? 1;
    final eventId =
        payload['id']?.toString() ?? '${DateTime.now().microsecondsSinceEpoch}';
    final receipt = FvLiveChatMessage(
      id: eventId,
      user: sender,
      userId: payload['senderId'] as String?,
      gifterLevel: level,
      kind: 'gift',
      giftId: gift.id,
      quantity: quantity,
      text: quantity > 1
          ? '${gift.symbol} ${gift.label} · ${quantity}x combo · ${gift.cost * quantity} coins'
          : '${gift.symbol} sent ${gift.label}',
    );
    // Owner QA previews already have their own renderer.
    final ownerLocalPreview =
        payload['qaHostPreview'] == true &&
        payload['senderId'] == widget.identity.id;
    if (quantity == 1 || ownerLocalPreview) {
      setState(() => _chat.add(receipt));
    }
    if (!ownerLocalPreview) {
      _enqueueGift(
        FvGiftPlayback(
          gift: gift,
          quantity: quantity,
          sender: sender,
          completionMessage: quantity > 1 ? receipt : null,
        ),
      );
    }
    _scheduleCohostGiftRefresh();
  }

  void _scheduleCohostGiftRefresh() {
    if (_activeCohostUserId == null) return;
    _cohostGiftRefreshTimer?.cancel();
    _cohostGiftRefreshTimer = Timer(
      const Duration(milliseconds: 400),
      () => unawaited(_refreshCohostGiftCoins()),
    );
  }

  Future<void> _refreshCohostGiftCoins() async {
    final userId = _activeCohostUserId;
    final backend = widget.liveBackend;
    if (userId == null || backend is! FvCohostGiftBackend) return;
    try {
      final coins = await backend.loadCohostGiftCoins(
        roomId: widget.room.id,
        cohostUserId: userId,
      );
      if (mounted && _activeCohostUserId == userId) {
        setState(() => _cohostGiftCoins = coins);
      }
    } catch (_) {
      // Do not invent a coin total when the authoritative read fails.
    }
  }

  void _enqueueGift(FvGiftPlayback playback) {
    _giftQueue.addAll(fvExpandGiftVisualCombo(playback));
    if (_giftPlayback == null) _playNextGift();
  }

  void _playNextGift({int? expectedSerial}) {
    // Ignore a late video callback or watchdog from an older gift.
    if (expectedSerial != null && expectedSerial != _giftSerial) return;
    _giftTimer?.cancel();
    final completedReceipt = _giftPlayback?.completionMessage;
    if (completedReceipt != null && mounted) {
      setState(() => _chat.add(completedReceipt));
    }
    if (_giftQueue.isEmpty) {
      if (mounted) setState(() => _giftPlayback = null);
      return;
    }
    final next = _giftQueue.removeAt(0);
    if (mounted) {
      setState(() {
        _giftPlayback = next;
        _giftSerial += 1;
      });
    }
    final serial = _giftSerial;
    _giftTimer = Timer(
      fvGiftPlaybackWatchdog(next),
      () => _playNextGift(expectedSerial: serial),
    );
  }

  Future<void> _postComment() async {
    final activity = _activity;
    final raw = _comment.text.trim();
    if (activity == null || raw.isEmpty) return;
    final text = raw.length > 160 ? raw.substring(0, 160) : raw;
    final id = 'comment-${DateTime.now().microsecondsSinceEpoch}';
    setState(() {
      _chat.add(
        FvLiveChatMessage(
          id: id,
          user: widget.room.host.displayName,
          userId: widget.identity.id,
          gifterLevel: _gifterLevel,
          text: text,
        ),
      );
      _comment.clear();
    });
    FocusManager.instance.primaryFocus?.unfocus();
    try {
      await activity.send('comment', <String, dynamic>{
        'id': id,
        'user': widget.room.host.displayName,
        'userId': widget.identity.id,
        'gifterLevel': _gifterLevel,
        'text': text,
      });
    } catch (_) {
      if (mounted) _showMessage('Comment could not send.');
    }
  }

  // Keep a profile image in the stage until a camera switch finishes.
  // Remote messages are best-effort; a timeout prevents a stuck fallback.
  void _setCameraFlipFallback(String userId, bool active) {
    if (active && _cameraFallbackUsers.contains(userId)) return;
    _cameraFallbackTimers.remove(userId)?.cancel();
    if (!mounted) return;
    setState(() {
      if (active) {
        _cameraFallbackUsers.add(userId);
      } else {
        _cameraFallbackUsers.remove(userId);
      }
    });
    if (active) {
      _cameraFallbackTimers[userId] = Timer(const Duration(seconds: 6), () {
        _cameraFallbackTimers.remove(userId);
        if (mounted) {
          setState(() => _cameraFallbackUsers.remove(userId));
        }
      });
    }
  }

  Future<void> _announceCameraFlip(bool active) async {
    final activity = _activity;
    if (activity == null) return;
    try {
      await activity
          .send('camera-flip', <String, dynamic>{
            'viewerId': widget.identity.id,
            'userId': widget.identity.id,
            'active': active,
          })
          .timeout(const Duration(milliseconds: 650));
    } catch (_) {
      // Local fallback still runs even when the room activity channel drops.
    }
  }

  Future<void> _flipCamera() async {
    final call = _call;
    if (call == null ||
        _connecting ||
        _ending ||
        !_cameraEnabled ||
        _flipCameraBusy) {
      return;
    }

    if (mounted) {
      setState(() => _flipCameraBusy = true);
    } else {
      _flipCameraBusy = true;
    }

    _setCameraFlipFallback(widget.identity.id, true);
    try {
      await _announceCameraFlip(true);
      fvRequireSuccess(await call.flipCamera(), 'Camera flip failed');
    } catch (_) {
      if (mounted) _showMessage('Camera flip failed.');
    } finally {
      await _announceCameraFlip(false);
      _setCameraFlipFallback(widget.identity.id, false);
      if (mounted) {
        setState(() => _flipCameraBusy = false);
      } else {
        _flipCameraBusy = false;
      }
    }
  }

  Future<void> _toggleMicrophone() async {
    final call = _call;
    if (call == null || _connecting || _ending) return;
    final next = !_micEnabled;
    try {
      fvRequireSuccess(
        await call.setMicrophoneEnabled(enabled: next),
        'Microphone change failed',
      );
      if (mounted) setState(() => _micEnabled = next);
    } catch (_) {
      if (mounted) _showMessage('Microphone change failed.');
    }
  }

  Future<void> _toggleCamera() async {
    final call = _call;
    if (call == null || _connecting || _ending || _flipCameraBusy) {
      return;
    }

    // Share the flip lock so camera power and lens changes never overlap.
    if (mounted) {
      setState(() => _flipCameraBusy = true);
    } else {
      _flipCameraBusy = true;
    }

    final next = !_cameraEnabled;
    try {
      fvRequireSuccess(
        await call.setCameraEnabled(enabled: next),
        'Camera change failed',
      );
      if (mounted) setState(() => _cameraEnabled = next);
    } catch (_) {
      if (mounted) _showMessage('Camera change failed.');
    } finally {
      if (mounted) {
        setState(() => _flipCameraBusy = false);
      } else {
        _flipCameraBusy = false;
      }
    }
  }

  Future<void> _handleCohostEvent(Map<String, dynamic> payload) async {
    final event = payload['_event'] as String?;
    final viewerId = (payload['viewerId'] ?? payload['userId'])?.toString();
    if (event == 'camera-flip') {
      if (viewerId != null && viewerId == _activeCohostUserId) {
        _setCameraFlipFallback(viewerId, payload['active'] == true);
      }
      return;
    }
    if (viewerId == null || viewerId == widget.identity.id) return;
    if (event == 'cohost-gift-ready') {
      if (viewerId == _activeCohostUserId) _scheduleCohostGiftRefresh();
      return;
    }

    switch (event) {
      case 'cohost-request':
        if (_activeCohostUserId != null || _pendingInviteUserId == viewerId) {
          return;
        }
        if (!mounted) return;
        setState(() {
          _cohostRequests.removeWhere(
            (item) =>
                (item['viewerId'] ?? item['userId'])?.toString() == viewerId,
          );
          _cohostRequests.insert(0, <String, dynamic>{
            ...payload,
            'viewerId': viewerId,
            'displayName': payload['displayName'] ?? 'Fameverse viewer',
          });
          if (_cohostRequests.length > 12) _cohostRequests.removeLast();
        });
        break;
      case 'cohost-invite-accepted':
        if (_pendingInviteUserId == viewerId) await _grantCohost(viewerId);
        break;
      case 'cohost-invite-declined':
      case 'cohost-invite-cancelled':
        if (_pendingInviteUserId == viewerId && mounted) {
          setState(() => _pendingInviteUserId = null);
        }
        break;
      case 'cohost-source-left':
        if (_activeCohostUserId == viewerId) {
          await _endCohost(notify: true);
        }
        break;
      case 'cohost-ended':
        if (_activeCohostUserId == viewerId && mounted) {
          setState(() => _activeCohostUserId = null);
        }
        break;
    }
  }

  Future<void> _inviteCohost(CallParticipantState participant) async {
    final activity = _activity;
    if (activity == null ||
        _activeCohostUserId != null ||
        _pendingInviteUserId != null ||
        participant.isLocal) {
      return;
    }
    setState(() => _pendingInviteUserId = participant.userId);
    await activity.send('cohost-invite', <String, dynamic>{
      'inviteId': 'invite-${DateTime.now().microsecondsSinceEpoch}',
      'viewerId': participant.userId,
      'userId': participant.userId,
      'displayName': participant.name,
    });
    if (mounted) _showMessage('Co-host invite sent to ${participant.name}.');
  }

  Future<void> _acceptCohostRequest(Map<String, dynamic> request) async {
    final viewerId = (request['viewerId'] ?? request['userId'])?.toString();
    if (viewerId == null || _activeCohostUserId != null) return;
    if (mounted) {
      setState(() {
        _cohostRequests.removeWhere(
          (item) =>
              (item['viewerId'] ?? item['userId'])?.toString() == viewerId,
        );
      });
    }
    await _grantCohost(viewerId, acceptedRequest: true);
  }

  Future<void> _declineCohostRequest(Map<String, dynamic> request) async {
    final viewerId = (request['viewerId'] ?? request['userId'])?.toString();
    final activity = _activity;
    if (viewerId == null || activity == null) return;
    if (mounted) {
      setState(() {
        _cohostRequests.removeWhere(
          (item) =>
              (item['viewerId'] ?? item['userId'])?.toString() == viewerId,
        );
      });
    }
    await activity.send('cohost-decline', <String, dynamic>{
      'viewerId': viewerId,
      'userId': viewerId,
    });
  }

  Future<void> _grantCohost(
    String viewerId, {
    bool acceptedRequest = false,
  }) async {
    final call = _call;
    final activity = _activity;
    if (call == null || activity == null) return;
    final gifting = widget.liveBackend;
    if (gifting is! FvCohostGiftBackend) {
      if (mounted) _showMessage('Co-host gift authorization unavailable.');
      return;
    }
    var permissionsGranted = false;
    try {
      await gifting.prepareCohostGiftSession(
        roomId: widget.room.id,
        cohostUserId: viewerId,
      );
      fvRequireSuccess(
        await call.grantPermissions(
          userId: viewerId,
          permissions: const <CallPermission>[
            CallPermission.sendAudio,
            CallPermission.sendVideo,
          ],
        ),
        'Could not grant co-host media permissions',
      );
      permissionsGranted = true;
      if (acceptedRequest) {
        await activity.send('cohost-accept', <String, dynamic>{
          'viewerId': viewerId,
          'userId': viewerId,
        });
      }
      await activity.send('cohost-active', <String, dynamic>{
        'viewerId': viewerId,
        'userId': viewerId,
      });
      if (mounted) {
        setState(() {
          _activeCohostUserId = viewerId;
          _cohostGiftCoins = null;
          _pendingInviteUserId = null;
        });
        _scheduleCohostGiftRefresh();
      }
    } catch (_) {
      if (permissionsGranted) {
        try {
          await call.revokePermissions(
            userId: viewerId,
            permissions: const <CallPermission>[
              CallPermission.sendAudio,
              CallPermission.sendVideo,
            ],
          );
        } catch (_) {}
      }
      try {
        await gifting.clearCohostGiftSession(roomId: widget.room.id);
      } catch (_) {}
      if (mounted) _showMessage('Co-host could not start.');
    }
  }

  Future<void> _endCohost({bool notify = true}) async {
    final userId = _activeCohostUserId;
    if (userId == null) return;
    final gifting = widget.liveBackend;
    if (gifting is FvCohostGiftBackend) {
      try {
        await gifting.clearCohostGiftSession(roomId: widget.room.id);
      } catch (_) {
        if (mounted) {
          _showMessage('Co-host gifts could not be disabled. End Live safely.');
        }
        return;
      }
    }
    final call = _call;
    if (call != null) {
      try {
        await call.revokePermissions(
          userId: userId,
          permissions: const <CallPermission>[
            CallPermission.sendAudio,
            CallPermission.sendVideo,
          ],
        );
      } catch (_) {}
    }
    if (notify) {
      try {
        await _activity?.send('cohost-ended', <String, dynamic>{
          'viewerId': userId,
          'userId': userId,
        });
      } catch (_) {}
    }
    if (mounted) {
      setState(() {
        _activeCohostUserId = null;
        _cohostGiftCoins = null;
      });
    }
  }

  Future<void> _cancelInvite() async {
    final userId = _pendingInviteUserId;
    final activity = _activity;
    if (userId == null || activity == null) return;
    await activity.send('cohost-invite-cancelled', <String, dynamic>{
      'viewerId': userId,
      'userId': userId,
    });
    if (mounted) setState(() => _pendingInviteUserId = null);
  }

  Future<void> _shareLive() async {
    final payload =
        'Fameverse Live · ${widget.room.host.displayName} · ${widget.room.title}\nRoom: ${widget.room.id}';
    await Clipboard.setData(ClipboardData(text: payload));
    if (mounted) _showMessage('Live room details copied.');
  }

  Future<void> _markRoomEnded() async {
    if (_ended) return;
    _ended = true;
    _heartbeat?.cancel();
    _tapRefresh?.cancel();
    try {
      await widget.liveBackend.endLiveRoom(
        roomId: widget.room.id,
        hostUserId: widget.identity.id,
      );
    } catch (_) {}
  }

  Future<void> _disposeTransport() async {
    await _viewerJoinSubscription?.cancel();
    _viewerJoinSubscription = null;
    _heartbeat?.cancel();
    _tapRefresh?.cancel();
    _giftTimer?.cancel();
    _cohostGiftRefreshTimer?.cancel();
    final activity = _activity;
    _activity = null;
    if (activity != null) {
      try {
        await activity.close();
      } catch (_) {}
    }
    final call = _call;
    _call = null;
    if (call != null) {
      try {
        await call.leave();
      } catch (_) {}
    }
    try {
      await StreamVideo.reset(disconnect: true);
    } catch (_) {}
  }

  Future<void> _confirmEndLive() async {
    if (!mounted || _ending || _confirmingEnd) return;
    setState(() => _confirmingEnd = true);
    try {
      final confirmed = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => AlertDialog(
          title: const Text('End this live?'),
          content: const Text('Everyone watching will be disconnected.'),
          actions: [
            TextButton(
              key: const Key('native-keep-live'),
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Keep streaming'),
            ),
            FilledButton(
              key: const Key('native-confirm-end-live'),
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: const Text('End Live'),
            ),
          ],
        ),
      );
      if (confirmed == true && mounted) await _endLive();
    } finally {
      if (mounted) setState(() => _confirmingEnd = false);
    }
  }

  Future<void> _endLive() async {
    if (_ending) return;
    setState(() => _ending = true);
    await _endCohost();
    final call = _call;
    if (call != null) {
      try {
        await call.stopLive();
      } catch (_) {}
      try {
        await call.end(reason: 'host_ended');
      } catch (_) {}
    }
    await _markRoomEnded();
    await _disposeTransport();
    if (mounted) Navigator.of(context).pop(true);
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  void _showProfileSheet() {
    unawaited(
      showNativeLiveProfileSheet(
        context: context,
        liveBackend: widget.liveBackend,
        identity: widget.identity,
        roomId: widget.room.id,
        profile: widget.room.host,
      ),
    );
  }

  void _showViewerSheet() {
    final call = _call;
    if (call == null) return;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF17101F),
      builder: (context) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(context).height * .62,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Viewers',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 12),
                Expanded(
                  child: PartialCallStateBuilder<List<CallParticipantState>>(
                    call: call,
                    selector: (state) => state.callParticipants,
                    builder: (context, participants) {
                      final viewers = participants
                          .where((participant) => !participant.isLocal)
                          .toList();
                      if (viewers.isEmpty) {
                        return const Center(child: Text('No viewers yet.'));
                      }
                      return ListView.separated(
                        itemCount: viewers.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (context, index) {
                          final participant = viewers[index];
                          final active =
                              participant.userId == _activeCohostUserId;
                          return ListTile(
                            leading: CircleAvatar(
                              foregroundImage:
                                  participant.image != null &&
                                      participant.image!.isNotEmpty
                                  ? NetworkImage(participant.image!)
                                  : null,
                              child: Text(
                                participant.name.isEmpty
                                    ? 'F'
                                    : participant.name[0].toUpperCase(),
                              ),
                            ),
                            title: Text(
                              participant.name.isEmpty
                                  ? 'Fameverse viewer'
                                  : participant.name,
                            ),
                            subtitle: Text(
                              active ? 'Co-hosting now' : 'Viewer',
                            ),
                            trailing: active
                                ? TextButton(
                                    onPressed: () {
                                      Navigator.of(context).pop();
                                      unawaited(_endCohost());
                                    },
                                    child: const Text('End'),
                                  )
                                : _activeCohostUserId == null &&
                                      _pendingInviteUserId == null
                                ? TextButton(
                                    onPressed: () {
                                      Navigator.of(context).pop();
                                      unawaited(_inviteCohost(participant));
                                    },
                                    child: const Text('Invite'),
                                  )
                                : null,
                          );
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _showCohostSheet() {
    final call = _call;
    if (call == null) return;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF17101F),
      builder: (context) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(context).height * .68,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Co-host',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 8),
                if (_activeCohostUserId != null)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Co-host is live'),
                    trailing: FilledButton.tonal(
                      onPressed: () {
                        Navigator.of(context).pop();
                        unawaited(_endCohost());
                      },
                      child: const Text('End co-host'),
                    ),
                  )
                else if (_pendingInviteUserId != null)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Invite pending'),
                    trailing: TextButton(
                      onPressed: () {
                        Navigator.of(context).pop();
                        unawaited(_cancelInvite());
                      },
                      child: const Text('Cancel'),
                    ),
                  ),
                if (_cohostRequests.isNotEmpty) ...[
                  const Text(
                    'Requests',
                    style: TextStyle(fontWeight: FontWeight.w900),
                  ),
                  ..._cohostRequests.map(
                    (request) => ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(
                        (request['displayName'] as String?) ??
                            'Fameverse viewer',
                      ),
                      subtitle: const Text('Wants to co-host'),
                      trailing: Wrap(
                        children: [
                          IconButton(
                            onPressed: () {
                              Navigator.of(context).pop();
                              unawaited(_declineCohostRequest(request));
                            },
                            icon: const Icon(Icons.close_rounded),
                          ),
                          IconButton.filled(
                            onPressed: () {
                              Navigator.of(context).pop();
                              unawaited(_acceptCohostRequest(request));
                            },
                            icon: const Icon(Icons.check_rounded),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const Divider(),
                ],
                const Text(
                  'Invite a viewer',
                  style: TextStyle(fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: PartialCallStateBuilder<List<CallParticipantState>>(
                    call: call,
                    selector: (state) => state.callParticipants,
                    builder: (context, participants) {
                      final viewers = participants
                          .where((participant) => !participant.isLocal)
                          .toList();
                      if (viewers.isEmpty) {
                        return const Center(
                          child: Text('No viewers to invite yet.'),
                        );
                      }
                      return ListView.builder(
                        itemCount: viewers.length,
                        itemBuilder: (context, index) {
                          final participant = viewers[index];
                          return ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: Text(
                              participant.name.isEmpty
                                  ? 'Fameverse viewer'
                                  : participant.name,
                            ),
                            trailing: TextButton(
                              onPressed:
                                  _activeCohostUserId == null &&
                                      _pendingInviteUserId == null
                                  ? () {
                                      Navigator.of(context).pop();
                                      unawaited(_inviteCohost(participant));
                                    }
                                  : null,
                              child: const Text('Invite'),
                            ),
                          );
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _showFMenu() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF17101F),
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Live controls',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 14),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  FvRoundLiveButton(
                    keyValue: const Key('native-live-flip'),
                    icon: Icons.cameraswitch_rounded,
                    label: 'Flip',
                    onPressed: _cameraEnabled && !_flipCameraBusy
                        ? () {
                            Navigator.of(context).pop();
                            unawaited(_flipCamera());
                          }
                        : null,
                  ),
                  FvRoundLiveButton(
                    keyValue: const Key('native-live-mic'),
                    icon: _micEnabled
                        ? Icons.mic_rounded
                        : Icons.mic_off_rounded,
                    label: _micEnabled ? 'Mute' : 'Unmute',
                    onPressed: () {
                      Navigator.of(context).pop();
                      unawaited(_toggleMicrophone());
                    },
                  ),
                  FvRoundLiveButton(
                    keyValue: const Key('native-live-camera'),
                    icon: _cameraEnabled
                        ? Icons.videocam_rounded
                        : Icons.videocam_off_rounded,
                    label: _cameraEnabled ? 'Camera' : 'Camera on',
                    onPressed: !_flipCameraBusy
                        ? () {
                            Navigator.of(context).pop();
                            unawaited(_toggleCamera());
                          }
                        : null,
                  ),
                  FvRoundLiveButton(
                    icon: Icons.group_add_rounded,
                    label: 'Co-host',
                    onPressed: () {
                      Navigator.of(context).pop();
                      _showCohostSheet();
                    },
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextButton.icon(
                key: const Key('host-share-live-action'),
                onPressed: () {
                  Navigator.of(context).pop();
                  unawaited(_shareLive());
                },
                icon: const Icon(Icons.ios_share_rounded),
                label: const Text('Share live'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    _comment.dispose();
    _viewerJoinSubscription?.cancel();
    _heartbeat?.cancel();
    _tapRefresh?.cancel();
    _giftTimer?.cancel();
    _cohostGiftRefreshTimer?.cancel();
    for (final timer in _cameraFallbackTimers.values) {
      timer.cancel();
    }
    _cameraFallbackTimers.clear();
    if (!_ended) unawaited(_markRoomEnded());
    unawaited(_disposeTransport());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final call = _call;
    final playbackSerial = _giftSerial;
    final cohostActive = _activeCohostUserId != null;
    final keyboardVisible = MediaQuery.viewInsetsOf(context).bottom > 0;
    final cohostCameraHeight = (MediaQuery.sizeOf(context).width - 24) / 2;

    return PopScope(
      canPop: _ended,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop && !_ending) unawaited(_confirmEndLive());
      },
      child: Scaffold(
        resizeToAvoidBottomInset: true,
        backgroundColor: Colors.black,
        body: Stack(
          fit: StackFit.expand,
          children: [
            if (call != null)
              NativeHostV2Stage(
                call: call,
                cameraEnabled: _cameraEnabled,
                activeCohostUserId: _activeCohostUserId,
                cohostGiftCoins: _cohostGiftCoins,
                hostCameraTransitioning: _cameraFallbackUsers.contains(
                  widget.identity.id,
                ),
                cohostCameraTransitioning:
                    _activeCohostUserId != null &&
                    _cameraFallbackUsers.contains(_activeCohostUserId),
              )
            else
              const FvLiveBackground(icon: Icons.videocam_off_rounded),
            const FvLiveGradient(),
            FvOwnerBroadcastOverlay(
              room: widget.room,
              isHost: true,
              call: call,
              fameTaps: _fameTaps,
              messages: _chat,
              comment: _comment,
              keyboardVisible: keyboardVisible,
              cohostCameraHeight: cohostActive ? cohostCameraHeight + 32 : 0,
              onProfile: _showProfileSheet,
              onRankings: () => unawaited(showNativeLiveRankings(context)),
              onViewers: call == null ? null : _showViewerSheet,
              onClose: _ending || _confirmingEnd ? null : _confirmEndLive,
              onSend: _postComment,
              onMenu: _showFMenu,
              showGiftActions: widget.onGiftPressed != null,
              onGift: widget.giftButtonEnabled ? widget.onGiftPressed : null,
              status:
                  _error ?? (_connecting ? 'Connecting your broadcast…' : null),
            ),
            if (_giftPlayback != null)
              NativeGiftOverlay(
                key: ValueKey<String>('host-gift-$_giftSerial'),
                playback: _giftPlayback!,
                onFinished: () => _playNextGift(expectedSerial: playbackSerial),
              ),
          ],
        ),
      ),
    );
  }
}
