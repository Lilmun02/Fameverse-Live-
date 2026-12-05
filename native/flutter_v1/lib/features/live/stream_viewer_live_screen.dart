import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:stream_video_flutter/stream_video_flutter.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fameverse_live_backend.dart';
import '../profile/fame_coin_store_screen.dart';
import 'native_live_components.dart';
import 'native_gift_receipt_gate.dart';
import 'native_live_profile_sheet.dart';
import 'native_live_comment_profile.dart';
import 'native_live_rankings.dart';
import 'native_live_stage.dart';
import 'stream_live_shared.dart';

class NativeViewerLiveScreen extends StatefulWidget {
  static Future<void> _lastTransportCleanup = Future<void>.value();

  const NativeViewerLiveScreen({
    required this.backend,
    required this.liveBackend,
    required this.identity,
    required this.viewerProfile,
    required this.room,
    this.onLiveJoined,
    this.onExitFeed,
    super.key,
  });

  final FameverseBackend backend;
  final FameverseLiveBackend liveBackend;
  final FvIdentity identity;
  final FvProfile viewerProfile;
  final FvLiveRoom room;
  final VoidCallback? onLiveJoined;
  final VoidCallback? onExitFeed;

  @override
  State<NativeViewerLiveScreen> createState() => _NativeViewerLiveScreenState();
}

class _NativeViewerLiveScreenState extends State<NativeViewerLiveScreen> {
  final TextEditingController _comment = TextEditingController();
  final List<FvLiveChatMessage> _chat = [];
  final List<FvGiftPlayback> _giftQueue = [];
  final FvGiftReceiptGate _giftEventGate = FvGiftReceiptGate();
  final Set<String> _cameraFallbackUsers = <String>{};
  final Map<String, Timer> _cameraFallbackTimers = <String, Timer>{};
  final List<double> _tapBuffer = [];
  final List<Map<String, dynamic>> _tapQueue = [];
  final List<int> _tapBursts = [];
  final Map<int, Offset> _tapPointerOrigins = <int, Offset>{};
  final Map<int, DateTime> _tapPointerStarted = <int, DateTime>{};
  final Stopwatch _tapClock = Stopwatch();
  Call? _call;
  Future<void>? _transportCleanup;
  Completer<void> _connectFinished = Completer<void>();
  bool _joinedOnce = false;
  FvLiveActivitySession? _activity;
  StreamSubscription<CallState>? _callStateSubscription;
  Timer? _tapFlushTimer;
  Timer? _giftTimer;
  Timer? _cohostGiftRefreshTimer;
  Timer? _cohostGiftLeaseTimer;
  FvGiftPlayback? _giftPlayback;
  bool _connecting = true;
  bool _leaving = false;
  bool _walletReady = false;
  bool _giftSending = false;
  bool _tapDraining = false;
  bool _tapSyncNoticeShown = false;
  bool _hostTapNoticeShown = false;
  bool _following = false;
  bool _followBusy = false;
  bool _cohostCameraEnabled = true;
  bool _cohostFlipBusy = false;
  bool _cohostMicEnabled = true;
  bool _cohostGiftLeaseRenewing = false;
  int _walletBalance = 0;
  int _gifterLevel = 1;
  int _fameTaps = 0;
  int _localTapCount = 0;
  int _giftSerial = 0;
  int? _cohostGiftCoins;
  String? _accountRole;
  String? _selfCohostState;
  String? _activeCohostUserId;
  Map<String, dynamic>? _incomingInvite;
  String? _error;

  bool get _canRefill => _accountRole == 'owner' || _accountRole == 'admin';
  bool get _selfIsCohost => _activeCohostUserId == widget.identity.id;
  int get _pendingTapCount =>
      _tapBuffer.length +
      _tapQueue.fold<int>(
        0,
        (total, batch) => total + (batch['times'] as List).length,
      );

  @override
  void initState() {
    super.initState();
    _fameTaps = widget.room.fameTaps;
    _tapClock.start();
    unawaited(_connect());
    unawaited(_loadFollowState());
  }

  Future<void> _loadFollowState() async {
    try {
      final network = await widget.backend.loadFollowNetwork(
        widget.identity.id,
      );
      if (mounted) {
        setState(
          () => _following = network.followingIds.contains(
            widget.room.hostUserId,
          ),
        );
      }
    } catch (_) {}
  }

  bool get _connectCancelled =>
      !mounted || _leaving || _transportCleanup != null;

  Future<void> _connect() async {
    // Capture the PREVIOUS page cleanup before an asynchronous yield;
    // otherwise a disposed page can accidentally await its own cleanup.
    final previousCleanup = NativeViewerLiveScreen._lastTransportCleanup;
    try {
      await WidgetsBinding.instance.endOfFrame;
      await previousCleanup;
      if (_connectCancelled) return;
      final credentials = await widget.liveBackend.issueLiveCredentials(
        roomId: widget.room.id,
        role: 'viewer',
      );
      if (_connectCancelled) return;
      await StreamVideo.reset(disconnect: true);
      if (_connectCancelled) return;
      final client = StreamVideo(
        credentials.apiKey,
        user: User.regular(
          userId: credentials.userId,
          name: widget.viewerProfile.displayName,
          image: widget.viewerProfile.avatarUrl,
        ),
        userToken: credentials.userToken,
        options: StreamVideoOptions(
          autoConnect: false,
          audioConfigurationPolicy: const AudioConfigurationPolicy.viewer(),
        ),
      );
      fvRequireSuccess(
        await client.connect(registerPushDevice: false),
        'Could not connect to Stream Video',
      );
      if (_connectCancelled) return;
      final call = client.makeCall(
        callType: StreamCallType.liveStream(),
        id: credentials.callId,
      );
      _call = call;
      fvRequireSuccess(
        call.setAudioBitrateProfile(SfuAudioBitrateProfile.voiceHighQuality),
        'Could not configure high-quality live audio',
      );
      fvRequireSuccess(
        await call.join(
          connectOptions: CallConnectOptions(
            camera: TrackOption.disabled(),
            microphone: TrackOption.disabled(),
          ),
        ),
        'Could not join the livestream',
      );
      if (_connectCancelled) return;

      _callStateSubscription?.cancel();
      _callStateSubscription = call.state.valueStream.listen((state) {
        if (state.endedAt != null || state.liveEndedAt != null) {
          _exitEndedLive();
        }
      });
      if (call.state.value.endedAt != null ||
          call.state.value.liveEndedAt != null) {
        _exitEndedLive();
        return;
      }

      _activity = widget.liveBackend.openLiveActivity(
        roomId: widget.room.id,
        onComment: _receiveComment,
        onGift: _receiveGift,
        onCohost: (payload) => unawaited(_handleCohostEvent(payload)),
      );
      _walletReady = true;
      _tapFlushTimer = Timer.periodic(const Duration(milliseconds: 1200), (_) {
        _flushTapBuffer();
      });
      if (mounted) setState(() => _connecting = false);
      if (!_joinedOnce && mounted) {
        _joinedOnce = true;
        widget.onLiveJoined?.call();
      }
      unawaited(_hydrateViewerState());
    } catch (error) {
      debugPrint('Fameverse viewer Live join failed: $error');
      // Cleanup awaits _connectFinished, so never await it from inside
      // this connection method: doing so would deadlock the Live Feed.
      unawaited(_disposeTransport());
      if (!mounted || _leaving) return;
      setState(() {
        _connecting = false;
        _error = 'Could not join this live. ${fvFriendlyError(error)}';
      });
    } finally {
      _connectFinished.complete();
    }
  }

  Future<void> _retryConnect() async {
    if (_connecting || _leaving || !mounted) return;
    final cleanup = _transportCleanup;
    if (cleanup != null) {
      try {
        await cleanup;
      } catch (_) {}
    }
    if (!mounted) return;
    _transportCleanup = null;
    _connectFinished = Completer<void>();
    setState(() {
      _connecting = true;
      _leaving = false;
      _error = null;
    });
    unawaited(_connect());
  }

  Future<void> _hydrateViewerState() async {
    try {
      final balance = await widget.liveBackend.loadWalletBalance(
        widget.identity.id,
      );
      if (mounted) {
        setState(() {
          _walletBalance = balance;
          _walletReady = true;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _walletReady = true);
    }

    try {
      final stats = await widget.liveBackend.loadGifterStats(
        widget.identity.id,
      );
      if (mounted) setState(() => _gifterLevel = stats.level);
    } catch (_) {}

    try {
      final role = await widget.backend.loadAccountRole(widget.identity.id);
      if (mounted) setState(() => _accountRole = role);
    } catch (_) {}

    try {
      final taps = await widget.liveBackend.loadTapTotal(widget.room.id);
      if (mounted) setState(() => _fameTaps = taps);
    } catch (_) {}
  }

  void _receiveComment(Map<String, dynamic> payload) {
    final text = (payload['text'] as String?)?.trim() ?? '';
    if (text.isEmpty || !mounted) return;
    setState(() {
      _chat.add(
        FvLiveChatMessage(
          id:
              payload['id']?.toString() ??
              '${DateTime.now().microsecondsSinceEpoch}',
          user: (payload['user'] as String?) ?? 'Fameverse viewer',
          userId: payload['userId'] as String?,
          gifterLevel: (payload['gifterLevel'] as num?)?.toInt() ?? 1,
          text: text.length > 160 ? text.substring(0, 160) : text,
        ),
      );
    });
  }

  void _receiveGift(Map<String, dynamic> payload) {
    final gift = fvGiftById(payload['giftId'] as String?);
    if (gift == null || !mounted) return;
    if (!_giftEventGate.shouldRender(payload['id']?.toString())) return;
    final quantity = ((payload['quantity'] as num?)?.toInt() ?? 1).clamp(
      1,
      100000,
    );
    final sender = (payload['sender'] as String?) ?? 'Fameverse viewer';
    final level = (payload['gifterLevel'] as num?)?.toInt() ?? 1;
    final receipt = FvLiveChatMessage(
      id:
          payload['id']?.toString() ??
          '${DateTime.now().microsecondsSinceEpoch}',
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
    if (quantity == 1) {
      setState(() => _chat.add(receipt));
    }
    _enqueueGift(
      FvGiftPlayback(
        gift: gift,
        quantity: quantity,
        sender: sender,
        completionMessage: quantity > 1 ? receipt : null,
      ),
    );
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
      // Never display a guessed total when the authoritative RPC fails.
    }
  }

  void _startCohostGiftLease() {
    _cohostGiftLeaseTimer?.cancel();
    _cohostGiftLeaseTimer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => unawaited(_renewCohostGiftLease()),
    );
  }

  Future<void> _renewCohostGiftLease() async {
    if (!mounted ||
        _cohostGiftLeaseRenewing ||
        !_selfIsCohost ||
        _selfCohostState != 'active') {
      return;
    }
    final backend = widget.liveBackend;
    if (backend is! FvCohostGiftBackend) return;
    _cohostGiftLeaseRenewing = true;
    try {
      await backend.renewCohostGiftSession(roomId: widget.room.id);
    } catch (_) {
      // Server-side lease expires after 60 seconds if this client cannot
      // confirm its active co-host session. Never extend credit in the UI.
    } finally {
      _cohostGiftLeaseRenewing = false;
    }
  }

  void _enqueueGift(FvGiftPlayback playback) {
    _giftQueue.addAll(fvExpandGiftVisualCombo(playback));
    if (_giftPlayback == null) _playNextGift();
  }

  void _playNextGift({int? expectedSerial}) {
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
    final text = _comment.text.trim();
    if (activity == null || text.isEmpty) return;
    final clean = text.length > 160 ? text.substring(0, 160) : text;
    final id = 'comment-${DateTime.now().microsecondsSinceEpoch}';
    setState(() {
      _chat.add(
        FvLiveChatMessage(
          id: id,
          user: widget.viewerProfile.displayName,
          userId: widget.identity.id,
          gifterLevel: _gifterLevel,
          text: clean,
        ),
      );
      _comment.clear();
    });
    FocusManager.instance.primaryFocus?.unfocus();
    try {
      await activity.send('comment', {
        'id': id,
        'user': widget.viewerProfile.displayName,
        'userId': widget.identity.id,
        'gifterLevel': _gifterLevel,
        'text': clean,
      });
    } catch (_) {
      if (mounted) _showMessage('Comment could not send.');
    }
  }

  Future<void> _broadcastGiftReceipt(Map<String, dynamic> payload) async {
    final activity = _activity;
    if (activity == null) {
      if (mounted) {
        _showMessage('Gift sent. Live animation sync is reconnecting.');
      }
      return;
    }

    for (var attempt = 0; attempt < 3; attempt += 1) {
      try {
        await activity.send('gift', payload);
        return;
      } catch (_) {
        if (attempt < 2) {
          await Future<void>.delayed(
            Duration(milliseconds: 180 * (attempt + 1)),
          );
        }
      }
    }

    if (mounted) {
      _showMessage('Gift sent. Live animation sync is reconnecting.');
    }
  }

  Future<bool> _sendGift(
    FvGiftDefinition gift,
    int quantity, {
    String? recipientUserId,
  }) async {
    if (_giftSending) return false;
    FocusManager.instance.primaryFocus?.unfocus();
    if (!_walletReady) {
      _showMessage('Gift wallet is reconnecting.');
      return false;
    }
    if (widget.room.hostUserId == widget.identity.id) {
      _showMessage('You cannot gift your own live.');
      return false;
    }
    if (quantity < 1 || quantity > 100000) {
      _showMessage('Gift amount must be between 1 and 100,000.');
      return false;
    }
    if (recipientUserId != null &&
        (recipientUserId != _activeCohostUserId ||
            recipientUserId == widget.identity.id)) {
      _showMessage('That co-host is not available to receive gifts.');
      return false;
    }
    final total = gift.cost * quantity;
    if (_walletBalance < total) {
      _showMessage(
        _walletBalance == 0
            ? 'Your Fame Coin balance is empty.'
            : 'Your Fame Coin balance is too low for that gift.',
      );
      return false;
    }
    setState(() => _giftSending = true);
    try {
      final backend = widget.liveBackend;
      late final FvGiftSendResult result;
      if (recipientUserId == null) {
        result = await backend.recordGift(
          roomId: widget.room.id,
          giftId: gift.id,
          quantity: quantity,
        );
      } else if (backend is FvCohostGiftBackend) {
        result = await backend.recordGiftToCohost(
          roomId: widget.room.id,
          giftId: gift.id,
          quantity: quantity,
          cohostUserId: recipientUserId,
        );
      } else {
        throw StateError('Co-host gifting is unavailable.');
      }
      final eventId = 'gift-${DateTime.now().microsecondsSinceEpoch}';
      // This receipt is presented locally; do not replay its own echo.
      _giftEventGate.shouldRender(eventId);
      final message = FvLiveChatMessage(
        id: eventId,
        user: widget.viewerProfile.displayName,
        userId: widget.identity.id,
        gifterLevel: result.level,
        kind: 'gift',
        giftId: gift.id,
        quantity: quantity,
        text: quantity > 1
            ? '${gift.symbol} ${gift.label} · ${quantity}x combo · ${gift.cost * quantity} coins'
            : '${gift.symbol} sent ${gift.label}',
      );
      if (mounted) {
        setState(() {
          _walletBalance = result.walletBalance;
          _gifterLevel = result.level;
          if (quantity == 1) _chat.add(message);
        });
      }
      _enqueueGift(
        FvGiftPlayback(
          gift: gift,
          quantity: quantity,
          sender: widget.viewerProfile.displayName,
          completionMessage: quantity > 1 ? message : null,
        ),
      );
      await _broadcastGiftReceipt(<String, dynamic>{
        'id': eventId,
        'sender': widget.viewerProfile.displayName,
        'senderId': widget.identity.id,
        'gifterLevel': result.level,
        'giftId': gift.id,
        'quantity': quantity,
        'totalCoins': total,
        'recipientId': recipientUserId ?? widget.room.hostUserId,
      });
      _scheduleCohostGiftRefresh();
      return true;
    } catch (error) {
      final text = error.toString().toLowerCase();
      if (text.contains('insufficient beta coin balance')) {
        _showMessage('Your Fame Coin balance is too low for that gift.');
      } else if (text.contains('beta wallet unavailable')) {
        _showMessage('Your Fame Coin wallet is unavailable right now.');
      } else if (text.contains('self gifting')) {
        _showMessage('You cannot gift your own live.');
      } else {
        _showMessage('Gift could not be recorded. Try again.');
      }
      return false;
    } finally {
      if (mounted) setState(() => _giftSending = false);
    }
  }

  Future<int> _refillWallet() async {
    if (!_canRefill) return _walletBalance;
    try {
      final balance = await widget.liveBackend.refillBetaWallet();
      if (mounted) setState(() => _walletBalance = balance);
      return balance;
    } catch (_) {
      if (mounted) {
        _showMessage('Test-coin refill is limited to owner/admin accounts.');
      }
      return _walletBalance;
    }
  }

  Future<void> _openCoinStore() async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => FameCoinStoreScreen(
          userId: widget.identity.id,
          onBalanceChanged: (balance) {
            if (!mounted) return;
            setState(() {
              _walletBalance = balance;
              _walletReady = true;
            });
          },
        ),
      ),
    );
    try {
      final balance = await widget.liveBackend.loadWalletBalance(
        widget.identity.id,
      );
      if (mounted) {
        setState(() {
          _walletBalance = balance;
          _walletReady = true;
        });
      }
    } catch (_) {}
  }

  void _showGiftTray() {
    FocusManager.instance.primaryFocus?.unfocus();
    // The recipient selector lives inside the gift tray, never over Live.
    final cohostId = _activeCohostUserId == widget.identity.id
        ? null
        : _activeCohostUserId;
    String? recipientId;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF140D1B),
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, setSheetState) => NativeGiftTray(
          coins: _walletBalance,
          canRefill: _canRefill,
          recipientSelector: cohostId == null
              ? null
              : Row(
                  children: [
                    const Text('Gift to'),
                    const SizedBox(width: 8),
                    TextButton(
                      key: const Key('gift-recipient-host'),
                      onPressed: () => setSheetState(() => recipientId = null),
                      child: Text(
                        'Host',
                        style: TextStyle(
                          color: recipientId == null
                              ? const Color(0xFFAD73FF)
                              : Colors.white70,
                        ),
                      ),
                    ),
                    TextButton(
                      key: const Key('gift-recipient-cohost'),
                      onPressed: () {
                        setSheetState(() => recipientId = cohostId);
                      },
                      child: Text(
                        'Co-host',
                        style: TextStyle(
                          color: recipientId == cohostId
                              ? const Color(0xFFAD73FF)
                              : Colors.white70,
                        ),
                      ),
                    ),
                  ],
                ),
          onSend: (gift, quantity) =>
              _sendGift(gift, quantity, recipientUserId: recipientId),
          onRefill: _refillWallet,
          onBuyCoins: () {
            Navigator.of(sheetContext).pop();
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) unawaited(_openCoinStore());
            });
          },
        ),
      ),
    ).then((_) {
      if (mounted) setState(() {});
    });
  }

  void _tapStage() {
    if (_connecting || _leaving) return;
    if (widget.identity.id == widget.room.hostUserId) {
      if (!_hostTapNoticeShown) {
        _hostTapNoticeShown = true;
        _showMessage('Hosts cannot send Fame Taps to their own Live.');
      }
      return;
    }
    _tapBuffer.add(_tapClock.elapsedMicroseconds / 1000.0);
    final serial = _localTapCount + 1;
    setState(() {
      _localTapCount = serial;
      _tapBursts.add(serial);
      if (_tapBursts.length > 14) _tapBursts.removeAt(0);
    });
    Future<void>.delayed(const Duration(milliseconds: 900), () {
      if (!mounted) return;
      setState(() => _tapBursts.remove(serial));
    });
    if (_tapBuffer.length >= 100) _flushTapBuffer();
  }

  void _queueTapBuffer() {
    if (_tapBuffer.isEmpty) return;
    final batch = List<double>.from(_tapBuffer);
    _tapBuffer.clear();
    final first = batch.first;
    _tapQueue.add({
      'id': 'tap-${DateTime.now().microsecondsSinceEpoch}',
      'times': batch.map((value) => value - first).toList(),
    });
  }

  void _flushTapBuffer() {
    _queueTapBuffer();
    unawaited(_drainTapQueue());
  }

  Future<void> _drainTapQueue() async {
    if (_tapDraining || _tapQueue.isEmpty) return;
    _tapDraining = true;
    try {
      while (_tapQueue.isNotEmpty) {
        final batch = _tapQueue.first;
        try {
          final result = await widget.liveBackend.recordTapBatch(
            roomId: widget.room.id,
            batchId: batch['id'] as String,
            timestamps: (batch['times'] as List).cast<double>(),
          );
          _tapQueue.removeAt(0);
          if (mounted) {
            setState(() {
              if (result.totalRawTaps > _fameTaps) {
                _fameTaps = result.totalRawTaps;
              }
            });
            _tapSyncNoticeShown = false;
          }
          if (result.classification == 'rejected') {
            if (mounted && !_tapSyncNoticeShown) {
              _tapSyncNoticeShown = true;
              final message = result.reasons.contains('host_self_tap')
                  ? 'Hosts cannot send Fame Taps to their own Live.'
                  : 'Fame Taps were rejected by this live session.';
              _showMessage(message);
            }
            break;
          }
        } catch (_) {
          if (mounted && !_tapSyncNoticeShown) {
            _tapSyncNoticeShown = true;
            _showMessage('Fame Taps could not sync. Check your connection.');
          }
          break;
        }
      }
    } finally {
      _tapDraining = false;
    }
  }

  Future<void> _toggleFollow() async {
    if (_followBusy || widget.room.hostUserId == widget.identity.id) return;
    setState(() => _followBusy = true);
    final next = !_following;
    try {
      await widget.backend.setFollowing(
        userId: widget.identity.id,
        targetId: widget.room.hostUserId,
        following: next,
      );
      if (mounted) setState(() => _following = next);
    } catch (_) {
      if (mounted) _showMessage('Could not update that connection.');
    } finally {
      if (mounted) setState(() => _followBusy = false);
    }
  }

  Future<void> _requestCohost() async {
    final activity = _activity;
    if (activity == null ||
        _selfCohostState != null ||
        _activeCohostUserId != null) {
      return;
    }
    setState(() => _selfCohostState = 'requested');
    try {
      await activity.send('cohost-request', {
        'viewerId': widget.identity.id,
        'userId': widget.identity.id,
        'displayName': widget.viewerProfile.displayName,
        'avatarUrl': widget.viewerProfile.avatarUrl,
      });
      if (mounted) _showMessage('Co-host request sent.');
    } catch (_) {
      // A failed transport send must not leave the viewer permanently
      // stuck in the pending state. Allow a fresh request after reconnect.
      if (!mounted) return;
      if (_selfCohostState == 'requested') {
        setState(() => _selfCohostState = null);
      }
      _showMessage('Could not send co-host request. Please try again.');
    }
  }

  Future<void> _handleCohostEvent(Map<String, dynamic> payload) async {
    final event = payload['_event'] as String?;
    final viewerId = (payload['viewerId'] ?? payload['userId'])?.toString();
    if (viewerId == null) return;

    if (event == 'camera-flip') {
      if (viewerId == widget.room.hostUserId ||
          viewerId == _activeCohostUserId) {
        _setCameraFlipFallback(viewerId, payload['active'] == true);
      }
      return;
    }

    if (event == 'cohost-active') {
      if (mounted) {
        setState(() {
          _activeCohostUserId = viewerId;
          _cohostGiftCoins = null;
        });
      }
      if (viewerId == widget.identity.id) await _activateSelfCohost();
      _scheduleCohostGiftRefresh();
      return;
    }
    if (event == 'cohost-gift-ready') {
      if (viewerId == _activeCohostUserId) _scheduleCohostGiftRefresh();
      return;
    }
    if (event == 'cohost-ended') {
      if (_activeCohostUserId == viewerId && mounted) {
        setState(() {
          _activeCohostUserId = null;
          _cohostGiftCoins = null;
        });
      }
      if (viewerId == widget.identity.id) {
        await _deactivateSelfCohost(notify: false);
      }
      return;
    }
    if (viewerId != widget.identity.id) return;

    switch (event) {
      case 'cohost-invite':
        if (_selfCohostState == 'active') break;
        setState(() {
          _incomingInvite = payload;
          _selfCohostState = 'invited';
        });
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _showInvitePrompt();
        });
        break;
      case 'cohost-invite-cancelled':
        if (mounted) {
          setState(() {
            _incomingInvite = null;
            if (_selfCohostState == 'invited') _selfCohostState = null;
          });
        }
        break;
      case 'cohost-decline':
        if (mounted) {
          setState(() => _selfCohostState = null);
          _showMessage('Co-host request declined.');
        }
        break;
      case 'cohost-accept':
        if (mounted) setState(() => _selfCohostState = 'connecting');
        break;
    }
  }

  void _showInvitePrompt() {
    if (_incomingInvite == null || !mounted) return;
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Co-host invite'),
        content: Text(
          '${widget.room.host.displayName} invited you to join the live on camera.',
        ),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.of(context).pop();
              unawaited(_declineInvite());
            },
            child: const Text('Decline'),
          ),
          FilledButton(
            onPressed: () {
              Navigator.of(context).pop();
              unawaited(_acceptInvite());
            },
            child: const Text('Accept'),
          ),
        ],
      ),
    );
  }

  Future<void> _acceptInvite() async {
    final activity = _activity;
    if (activity == null) return;
    setState(() {
      _incomingInvite = null;
      _selfCohostState = 'connecting';
    });
    await activity.send('cohost-invite-accepted', {
      'viewerId': widget.identity.id,
      'userId': widget.identity.id,
    });
  }

  Future<void> _declineInvite() async {
    final activity = _activity;
    if (activity == null) return;
    setState(() {
      _incomingInvite = null;
      _selfCohostState = null;
    });
    await activity.send('cohost-invite-declined', {
      'viewerId': widget.identity.id,
      'userId': widget.identity.id,
    });
  }

  Future<void> _activateSelfCohost() async {
    final call = _call;
    if (call == null) return;
    for (var attempt = 0; attempt < 12; attempt += 1) {
      if (call.hasPermission(CallPermission.sendAudio) &&
          call.hasPermission(CallPermission.sendVideo)) {
        break;
      }
      await Future<void>.delayed(const Duration(milliseconds: 180));
    }
    if (!call.hasPermission(CallPermission.sendAudio) ||
        !call.hasPermission(CallPermission.sendVideo)) {
      if (mounted) {
        setState(() => _selfCohostState = null);
        _showMessage('Co-host media permission did not arrive. Try again.');
      }
      return;
    }
    try {
      fvRequireSuccess(
        await call.setMicrophoneEnabled(enabled: true),
        'Could not enable co-host microphone',
      );
      fvRequireSuccess(
        await call.setCameraEnabled(enabled: true),
        'Could not enable co-host camera',
      );
      final gifting = widget.liveBackend;
      if (gifting is! FvCohostGiftBackend) {
        throw StateError('Co-host gift authorization unavailable');
      }
      await gifting.activateCohostGiftSession(roomId: widget.room.id);
      await _activity?.send('cohost-gift-ready', {
        'viewerId': widget.identity.id,
        'userId': widget.identity.id,
      });
      _scheduleCohostGiftRefresh();
      if (mounted) {
        setState(() {
          _selfCohostState = 'active';
          _cohostCameraEnabled = true;
          _cohostMicEnabled = true;
        });
        _startCohostGiftLease();
      }
    } catch (_) {
      await _deactivateSelfCohost();
      if (mounted) {
        _showMessage(
          'Co-host activation failed. Gift routing was not enabled.',
        );
      }
    }
  }

  Future<void> _deactivateSelfCohost({bool notify = true}) async {
    _cohostGiftLeaseTimer?.cancel();
    _cohostGiftLeaseTimer = null;
    final call = _call;
    if (call != null) {
      try {
        await call
            .setCameraEnabled(enabled: false)
            .timeout(const Duration(milliseconds: 900));
      } catch (_) {}
      try {
        await call
            .setMicrophoneEnabled(enabled: false)
            .timeout(const Duration(milliseconds: 900));
      } catch (_) {}
    }
    final gifting = widget.liveBackend;
    if (gifting is FvCohostGiftBackend) {
      try {
        await gifting.clearCohostGiftSession(roomId: widget.room.id);
      } catch (_) {}
    }
    if (notify) {
      try {
        await _activity
            ?.send('cohost-source-left', {
              'viewerId': widget.identity.id,
              'userId': widget.identity.id,
            })
            .timeout(const Duration(milliseconds: 700));
      } catch (_) {}
    }
    if (mounted) {
      setState(() {
        _selfCohostState = null;
        if (_activeCohostUserId == widget.identity.id) {
          _activeCohostUserId = null;
          _cohostGiftCoins = null;
        }
      });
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

  Future<void> _flipCohostCamera() async {
    final call = _call;
    if (!_selfIsCohost ||
        !_cohostCameraEnabled ||
        call == null ||
        _cohostFlipBusy) {
      return;
    }

    if (mounted) {
      setState(() => _cohostFlipBusy = true);
    } else {
      _cohostFlipBusy = true;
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
        setState(() => _cohostFlipBusy = false);
      } else {
        _cohostFlipBusy = false;
      }
    }
  }

  Future<void> _toggleCohostMic() async {
    if (!_selfIsCohost || _call == null) return;
    final next = !_cohostMicEnabled;
    try {
      fvRequireSuccess(
        await _call!.setMicrophoneEnabled(enabled: next),
        'Microphone change failed',
      );
      if (mounted) setState(() => _cohostMicEnabled = next);
    } catch (_) {
      if (mounted) _showMessage('Microphone change failed.');
    }
  }

  Future<void> _toggleCohostCamera() async {
    if (!_selfIsCohost || _call == null || _cohostFlipBusy) return;

    // Share the flip lock so camera power and lens changes never overlap.
    if (mounted) {
      setState(() => _cohostFlipBusy = true);
    } else {
      _cohostFlipBusy = true;
    }

    final next = !_cohostCameraEnabled;
    try {
      fvRequireSuccess(
        await _call!.setCameraEnabled(enabled: next),
        'Camera change failed',
      );
      if (mounted) setState(() => _cohostCameraEnabled = next);
    } catch (_) {
      if (mounted) _showMessage('Camera change failed.');
    } finally {
      if (mounted) {
        setState(() => _cohostFlipBusy = false);
      } else {
        _cohostFlipBusy = false;
      }
    }
  }

  Future<void> _shareLive() async {
    final payload =
        'Fameverse Live · ${widget.room.host.displayName} · ${widget.room.title}\nRoom: ${widget.room.id}';
    await Clipboard.setData(ClipboardData(text: payload));
    if (mounted) _showMessage('Live room details copied.');
  }

  bool _openingCommentProfile = false;

  Future<void> _showCommentProfile(String userId) async {
    if (_openingCommentProfile || !mounted) return;
    _openingCommentProfile = true;
    try {
      await showNativeLiveCommentProfile(
        context: context,
        liveBackend: widget.liveBackend,
        identity: widget.identity,
        roomId: widget.room.id,
        userId: userId,
        backend: widget.backend,
      );
    } finally {
      _openingCommentProfile = false;
    }
  }

  void _showProfileSheet() {
    unawaited(
      showNativeLiveProfileSheet(
        context: context,
        liveBackend: widget.liveBackend,
        backend: widget.backend,
        identity: widget.identity,
        roomId: widget.room.id,
        profile: widget.room.host,
        onFollowingChanged: (following) {
          if (mounted) setState(() => _following = following);
        },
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
          height: MediaQuery.sizeOf(context).height * .6,
          child: Padding(
            padding: const EdgeInsets.all(18),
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
                      if (participants.isEmpty) {
                        return const Center(child: Text('No viewers yet.'));
                      }
                      return ListView.separated(
                        itemCount: participants.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (context, index) {
                          final participant = participants[index];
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
                              participant.userId == widget.room.hostUserId
                                  ? 'Host'
                                  : participant.userId == _activeCohostUserId
                                  ? 'Co-host'
                                  : 'Viewer',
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
                'Live actions',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 14),
              if (_selfIsCohost) ...[
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    FvRoundLiveButton(
                      icon: Icons.cameraswitch_rounded,
                      label: 'Flip',
                      onPressed: _cohostCameraEnabled && !_cohostFlipBusy
                          ? () {
                              Navigator.of(context).pop();
                              unawaited(_flipCohostCamera());
                            }
                          : null,
                    ),
                    FvRoundLiveButton(
                      icon: _cohostMicEnabled
                          ? Icons.mic_rounded
                          : Icons.mic_off_rounded,
                      label: _cohostMicEnabled ? 'Mute' : 'Unmute',
                      onPressed: () {
                        Navigator.of(context).pop();
                        unawaited(_toggleCohostMic());
                      },
                    ),
                    FvRoundLiveButton(
                      icon: _cohostCameraEnabled
                          ? Icons.videocam_rounded
                          : Icons.videocam_off_rounded,
                      label: _cohostCameraEnabled ? 'Camera' : 'Camera on',
                      onPressed: !_cohostFlipBusy
                          ? () {
                              Navigator.of(context).pop();
                              unawaited(_toggleCohostCamera());
                            }
                          : null,
                    ),
                    FvRoundLiveButton(
                      icon: Icons.call_end_rounded,
                      label: 'Leave cohost',
                      onPressed: () {
                        Navigator.of(context).pop();
                        unawaited(_deactivateSelfCohost());
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextButton.icon(
                  onPressed: () {
                    Navigator.of(context).pop();
                    unawaited(_shareLive());
                  },
                  icon: const Icon(Icons.ios_share_rounded),
                  label: const Text('Share live'),
                ),
              ] else
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    FvRoundLiveButton(
                      icon: Icons.group_add_rounded,
                      label:
                          _selfCohostState == 'requested' ||
                              _selfCohostState == 'connecting'
                          ? 'Requested'
                          : 'Co-host',
                      onPressed:
                          _selfCohostState == null &&
                              _activeCohostUserId == null
                          ? () {
                              Navigator.of(context).pop();
                              unawaited(_requestCohost());
                            }
                          : null,
                    ),
                    FvRoundLiveButton(
                      icon: Icons.ios_share_rounded,
                      label: 'Share',
                      onPressed: () {
                        Navigator.of(context).pop();
                        unawaited(_shareLive());
                      },
                    ),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _schedulePop() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (widget.onExitFeed != null) {
        widget.onExitFeed!();
      } else {
        Navigator.of(context).maybePop();
      }
    });
  }

  Future<void> _leave() async {
    if (_leaving) return;
    setState(() => _leaving = true);
    _queueTapBuffer();
    unawaited(_drainTapQueue());

    if (_selfIsCohost) {
      try {
        await _activity
            ?.send('cohost-source-left', {
              'viewerId': widget.identity.id,
              'userId': widget.identity.id,
            })
            .timeout(const Duration(milliseconds: 500));
      } catch (_) {}
    }

    _schedulePop();
    unawaited(_disposeTransport());
  }

  void _exitEndedLive() {
    if (_leaving || !mounted) return;
    setState(() => _leaving = true);
    _queueTapBuffer();
    unawaited(_drainTapQueue());
    _schedulePop();
    unawaited(_disposeTransport());
  }

  Future<void> _disposeTransport() {
    final current = _transportCleanup;
    if (current != null) return current;

    // Chain cleanup jobs so a late swipe cannot reset the next Stream call.
    final previous = NativeViewerLiveScreen._lastTransportCleanup;
    Future<void> runCleanup() async {
      try {
        await previous;
      } catch (_) {
        // A failed old cleanup must not block future Live sessions forever.
      }
      await _performTransportCleanup();
    }

    final cleanup = runCleanup();
    _transportCleanup = cleanup;
    NativeViewerLiveScreen._lastTransportCleanup = cleanup;
    return cleanup;
  }

  Future<void> _performTransportCleanup() async {
    // Wait until an in-flight credential/connect/join operation has stopped
    // before releasing the global Stream client and any room attachment.
    await _connectFinished.future;
    _tapFlushTimer?.cancel();
    _giftTimer?.cancel();
    _cohostGiftRefreshTimer?.cancel();
    _cohostGiftLeaseTimer?.cancel();
    _cohostGiftLeaseTimer = null;
    // Revoke gift attribution before leaving media. If the network is gone,
    // the server's 60-second lease remains the fail-closed fallback.
    if (_selfIsCohost) {
      final gifting = widget.liveBackend;
      if (gifting is FvCohostGiftBackend) {
        try {
          await gifting
              .clearCohostGiftSession(roomId: widget.room.id)
              .timeout(const Duration(milliseconds: 800));
        } catch (_) {
          // Leave cannot be held hostage by a disconnected gift backend.
        }
      }
    }
    await _callStateSubscription?.cancel();
    _callStateSubscription = null;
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

  void _showMessage(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  void dispose() {
    _comment.dispose();
    _tapFlushTimer?.cancel();
    _giftTimer?.cancel();
    _cohostGiftRefreshTimer?.cancel();
    _cohostGiftLeaseTimer?.cancel();
    for (final timer in _cameraFallbackTimers.values) {
      timer.cancel();
    }
    _cameraFallbackTimers.clear();
    _queueTapBuffer();
    unawaited(_drainTapQueue());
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
      canPop: _leaving,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop) unawaited(_leave());
      },
      child: Scaffold(
        resizeToAvoidBottomInset: true,
        backgroundColor: Colors.black,
        body: Listener(
          behavior: HitTestBehavior.translucent,
          onPointerDown: (event) {
            final size = MediaQuery.sizeOf(context);
            final point = event.position;
            // Track only the central video stage, not the header, chat composer,
            // or the vertical viewer controls on the right.
            if (point.dy >= 105 &&
                point.dy <= size.height - 285 &&
                point.dx <= size.width - 150) {
              _tapPointerOrigins[event.pointer] = point;
              _tapPointerStarted[event.pointer] = DateTime.now();
            }
          },
          onPointerUp: (event) {
            final origin = _tapPointerOrigins.remove(event.pointer);
            final started = _tapPointerStarted.remove(event.pointer);
            if (origin == null || started == null) return;
            final moved = (event.position - origin).distance;
            final held = DateTime.now().difference(started);
            if (moved <= 18 && held <= const Duration(milliseconds: 500)) {
              _tapStage();
            }
          },
          onPointerCancel: (event) {
            _tapPointerOrigins.remove(event.pointer);
            _tapPointerStarted.remove(event.pointer);
          },
          child: Stack(
            fit: StackFit.expand,
            children: [
              if (call != null)
                NativeViewerV2Stage(
                  call: call,
                  hostUserId: widget.room.hostUserId,
                  activeCohostUserId: _activeCohostUserId,
                  cohostGiftCoins: _cohostGiftCoins,
                  hostCameraTransitioning: _cameraFallbackUsers.contains(
                    widget.room.hostUserId,
                  ),
                  cohostCameraTransitioning:
                      _activeCohostUserId != null &&
                      _cameraFallbackUsers.contains(_activeCohostUserId),
                )
              else
                const FvLiveBackground(),
              const FvLiveGradient(),
              SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 12, 14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          IconButton.filledTonal(
                            onPressed: _leaving ? null : _leave,
                            icon: const Icon(Icons.arrow_back_rounded),
                          ),
                          const SizedBox(width: 6),
                          GestureDetector(
                            onTap: _showProfileSheet,
                            child: NativeProfileAvatar(
                              profile: widget.room.host,
                              radius: 18,
                            ),
                          ),
                          const SizedBox(width: 3),
                          IconButton(
                            key: const Key('viewer-live-rankings-button'),
                            onPressed: () =>
                                unawaited(showNativeLiveRankings(context)),
                            constraints: const BoxConstraints.tightFor(
                              width: 28,
                              height: 28,
                            ),
                            padding: EdgeInsets.zero,
                            visualDensity: VisualDensity.compact,
                            icon: const Icon(
                              Icons.emoji_events_rounded,
                              size: 16,
                              color: Color(0xFFFFC75A),
                            ),
                            tooltip: 'Rankings',
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Flexible(
                                      child: FittedBox(
                                        fit: BoxFit.scaleDown,
                                        alignment: Alignment.centerLeft,
                                        child: Text(
                                          widget.room.host.handle,
                                          maxLines: 1,
                                          softWrap: false,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w900,
                                          ),
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    const FvLiveBadge(),
                                  ],
                                ),
                                Text(
                                  widget.room.title,
                                  maxLines: 1,
                                  softWrap: false,
                                  overflow: TextOverflow.fade,
                                  style: const TextStyle(
                                    color: Color(0xFFD1C7D7),
                                    fontSize: 11,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (widget.room.hostUserId != widget.identity.id)
                            TextButton(
                              onPressed: _followBusy ? null : _toggleFollow,
                              child: Text(_following ? 'Following' : 'Follow'),
                            ),
                          if (call != null)
                            GestureDetector(
                              onTap: _showViewerSheet,
                              child: PartialCallStateBuilder<int>(
                                call: call,
                                selector: (state) =>
                                    state.callParticipants.length,
                                builder: (context, count) => _ViewerStatChip(
                                  icon: Icons.visibility_rounded,
                                  text: '$count',
                                ),
                              ),
                            ),
                          const SizedBox(width: 5),
                          _ViewerStatChip(
                            icon: Icons.local_fire_department_rounded,
                            text: '${_fameTaps + _pendingTapCount}',
                          ),
                        ],
                      ),
                      if (_connecting || _error != null) ...[
                        const SizedBox(height: 10),
                        if (_connecting)
                          const FvLiveStatusCard(
                            icon: Icons.wifi_tethering_rounded,
                            text: 'Joining live…',
                          ),
                        if (_error != null) ...[
                          FvLiveStatusCard(
                            icon: Icons.error_outline_rounded,
                            text: _error!,
                          ),
                          Align(
                            alignment: Alignment.centerLeft,
                            child: TextButton.icon(
                              onPressed: _connecting ? null : _retryConnect,
                              icon: const Icon(Icons.refresh_rounded, size: 16),
                              label: const Text('Try again'),
                            ),
                          ),
                        ],
                      ],
                      if (!keyboardVisible) ...[
                        if (cohostActive)
                          SizedBox(height: cohostCameraHeight + 32)
                        else
                          const Spacer(),
                        if (widget.room.goal.isNotEmpty)
                          Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 7,
                            ),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: .44),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              'Goal · ${widget.room.goal}',
                              style: const TextStyle(fontSize: 11),
                            ),
                          ),
                        if (_selfCohostState == 'requested' ||
                            _selfCohostState == 'connecting')
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Text(
                              _selfCohostState == 'connecting'
                                  ? 'Connecting co-host camera…'
                                  : 'Co-host request pending…',
                              style: const TextStyle(
                                color: Color(0xFFD9C4FF),
                                fontSize: 11,
                              ),
                            ),
                          ),
                      ],
                      if (keyboardVisible)
                        Expanded(
                          child: SingleChildScrollView(
                            reverse: true,
                            child: FvLiveChatList(
                              messages: _chat,
                              onUserTap: _showCommentProfile,
                            ),
                          ),
                        )
                      else
                        SizedBox(
                          height: cohostActive ? 250 : 220,
                          child: SingleChildScrollView(
                            reverse: true,
                            child: FvLiveChatList(
                              messages: _chat,
                              onUserTap: _showCommentProfile,
                            ),
                          ),
                        ),
                      const SizedBox(height: 8),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Expanded(
                            child: FvLiveCommentComposer(
                              controller: _comment,
                              hintText: 'Say something...',
                            ),
                          ),
                          const SizedBox(width: 5),
                          IconButton.filled(
                            onPressed: _postComment,
                            style: IconButton.styleFrom(
                              backgroundColor: const Color(0xFF6F35C5),
                              foregroundColor: Colors.white,
                            ),
                            icon: const Icon(Icons.arrow_upward_rounded),
                            tooltip: 'Send comment',
                          ),
                          const SizedBox(width: 4),
                          IconButton.filled(
                            key: const Key('viewer-gift-button'),
                            onPressed: _walletReady ? _showGiftTray : null,
                            style: IconButton.styleFrom(
                              backgroundColor: const Color(0xFF211529),
                              foregroundColor: const Color(0xFFFFC65A),
                              side: const BorderSide(color: Color(0xFF4B365B)),
                            ),
                            icon: const Icon(Icons.card_giftcard_rounded),
                            tooltip: 'Gifts',
                          ),
                          const SizedBox(width: 4),
                          FvFameActionButton(
                            onPressed: _showFMenu,
                            tooltip: 'Live actions',
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              ..._tapBursts.map(
                (serial) => Positioned(
                  right: 16 + (serial % 3) * 16,
                  bottom: 86,
                  child: IgnorePointer(
                    child: _TapBurstParticle(serial: serial),
                  ),
                ),
              ),
              if (_giftPlayback != null)
                NativeGiftOverlay(
                  key: ValueKey('viewer-gift-$_giftSerial'),
                  playback: _giftPlayback!,
                  onFinished: () =>
                      _playNextGift(expectedSerial: playbackSerial),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TapBurstParticle extends StatelessWidget {
  const _TapBurstParticle({required this.serial});

  final int serial;

  @override
  Widget build(BuildContext context) {
    final symbol = serial.isEven ? '🔥' : 'F';
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: const Duration(milliseconds: 850),
      curve: Curves.easeOut,
      builder: (context, progress, child) {
        return Opacity(
          opacity: (1 - progress).clamp(0, 1),
          child: Transform.translate(
            offset: Offset(0, -118 * progress),
            child: Transform.scale(
              scale: .82 + (.28 * (1 - progress)),
              child: child,
            ),
          ),
        );
      },
      child: Text(
        symbol,
        style: TextStyle(
          color: symbol == 'F' ? const Color(0xFFB96BFF) : null,
          fontSize: 28,
          fontWeight: FontWeight.w900,
          shadows: const [Shadow(blurRadius: 8, color: Colors.black)],
        ),
      ),
    );
  }
}

class _ViewerStatChip extends StatelessWidget {
  const _ViewerStatChip({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: .45),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12),
          const SizedBox(width: 3),
          Text(
            text,
            style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800),
          ),
        ],
      ),
    );
  }
}
