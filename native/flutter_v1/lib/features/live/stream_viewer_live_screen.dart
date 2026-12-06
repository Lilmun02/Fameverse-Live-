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
import 'native_live_rankings.dart';
import 'native_live_stage.dart';
import 'stream_live_shared.dart';
import 'fv_live_tap_sync.dart';

part 'stream_viewer_activity_part.dart';
part 'stream_viewer_taps_part.dart';
part 'stream_viewer_cohost_part.dart';
part 'stream_viewer_actions_part.dart';
part 'stream_viewer_layout_part.dart';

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

abstract class _ViewerStateBase extends State<NativeViewerLiveScreen>
    with WidgetsBindingObserver {
  final TextEditingController _comment = TextEditingController();
  final List<FvLiveChatMessage> _chat = [];
  final List<FvGiftPlayback> _giftQueue = [];
  final FvGiftReceiptGate _giftEventGate = FvGiftReceiptGate();
  final Set<String> _cameraFallbackUsers = <String>{};
  final Map<String, Timer> _cameraFallbackTimers = <String, Timer>{};
  final List<double> _tapBuffer = [];
  final List<Map<String, dynamic>> _tapQueue = [];
  final List<int> _tapBursts = [];
  final Stopwatch _tapClock = Stopwatch();
  Call? _call;
  Future<void>? _transportCleanup;
  final Completer<void> _connectFinished = Completer<void>();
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
  bool _following = false;
  bool _followBusy = false;
  bool _cohostCameraEnabled = true;
  bool _cohostFlipBusy = false;
  bool _cohostMicEnabled = true;
  bool _cohostGiftLeaseRenewing = false;
  int _walletBalance = 0;
  int _gifterLevel = 1;
  int _fameTaps = 0;
  late final FvLiveTapSync _tapSync;
  bool _tapForeground = false;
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

  @override
  void initState() {
    super.initState();
    _fameTaps = widget.room.fameTaps;
    final lifecycle = WidgetsBinding.instance.lifecycleState;
    _tapForeground =
        lifecycle == null || lifecycle == AppLifecycleState.resumed;
    _tapSync = FvLiveTapSync(
      initialTotal: _fameTaps,
      loadTotal: () => widget.liveBackend.loadTapTotal(widget.room.id),
      onTotal: (total) {
        if (mounted && !_leaving) setState(() => _fameTaps = total);
      },
    );
    WidgetsBinding.instance.addObserver(this);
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
      if (_tapForeground && !_connectCancelled) _tapSync.start();
      if (!_joinedOnce && mounted) {
        _joinedOnce = true;
        widget.onLiveJoined?.call();
      }
      unawaited(_hydrateViewerState());
    } catch (error) {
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

  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _tapForeground = state == AppLifecycleState.resumed;
    if (!_tapForeground) {
      _tapSync.stop();
    } else if (!_connecting && !_connectCancelled && _call != null) {
      _tapSync.start();
    }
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
    _tapSync.stop();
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
    _tapSync.stop();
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
    _tapSync.stop();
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
    WidgetsBinding.instance.removeObserver(this);
    _tapSync.stop();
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

  void _receiveComment(Map<String, dynamic> payload);
  void _receiveGift(Map<String, dynamic> payload);
  void _scheduleCohostGiftRefresh();
  Future<void> _refreshCohostGiftCoins();
  void _startCohostGiftLease();
  Future<void> _renewCohostGiftLease();
  void _enqueueGift(FvGiftPlayback playback);
  void _playNextGift({int? expectedSerial});
  Future<void> _postComment();
  Future<void> _broadcastGiftReceipt(Map<String, dynamic> payload);
  Future<bool> _sendGift(
    FvGiftDefinition gift,
    int quantity, {
    String? recipientUserId,
  });
  Future<int> _refillWallet();
  Future<void> _openCoinStore();
  void _showGiftTray();
  void _tapStage();
  void _queueTapBuffer();
  void _flushTapBuffer();
  Future<void> _drainTapQueue();
  Future<void> _toggleFollow();
  Future<void> _requestCohost();
  Future<void> _handleCohostEvent(Map<String, dynamic> payload);
  void _showInvitePrompt();
  Future<void> _acceptInvite();
  Future<void> _declineInvite();
  Future<void> _activateSelfCohost();
  Future<void> _deactivateSelfCohost({bool notify = true});
  void _setCameraFlipFallback(String userId, bool active);
  Future<void> _announceCameraFlip(bool active);
  Future<void> _flipCohostCamera();
  Future<void> _toggleCohostMic();
  Future<void> _toggleCohostCamera();
  Future<void> _shareLive();
  void _showProfileSheet();
  void _showViewerSheet();
  void _showFMenu();
}

class _NativeViewerLiveScreenState extends _ViewerStateBase
    with
        _ViewerActivity,
        _ViewerTaps,
        _ViewerCohost,
        _ViewerActions,
        _ViewerLayout {}
