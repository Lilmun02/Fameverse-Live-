import 'dart:async';

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fameverse_live_backend.dart';
import '../../data/fv_live_draft_saved.dart';
import 'native_live_components.dart';
import 'stream_live_screen.dart';

part 'native_camera_setup_view.dart';

class NativeCameraScreen extends StatefulWidget {
  const NativeCameraScreen({
    required this.liveBackend,
    required this.identity,
    required this.profile,
    required this.onLiveEnded,
    super.key,
  });

  final FameverseLiveBackend liveBackend;
  final FvIdentity identity;
  final FvProfile profile;
  final Future<void> Function() onLiveEnded;

  @override
  State<NativeCameraScreen> createState() => _NativeCameraScreenState();
}

class _NativeCameraScreenState extends State<NativeCameraScreen> {
  final TextEditingController _title = TextEditingController();
  final TextEditingController _goal = TextEditingController();
  CameraController? _permissionProbe;
  CameraController? _previewController;
  Future<void>? _previewInitialization;
  String? _previewError;
  late final StreamSubscription<FvLiveDraftSaved> _draftSubscription;
  String _savedTitle = '';
  String _savedGoal = '';
  int _draftRevision = 0;
  bool _loadingDraft = true;
  bool _confirmingLive = false;
  bool _liveBusy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _draftSubscription = fvLiveDraftSaves.listen(_applySavedDraft);
    unawaited(_loadDraft());
  }

  @override
  void dispose() {
    unawaited(_draftSubscription.cancel());
    _title.dispose();
    _goal.dispose();
    final controller = _permissionProbe;
    _permissionProbe = null;
    if (controller != null) unawaited(controller.dispose());
    final preview = _previewController;
    _previewController = null;
    if (preview != null) unawaited(preview.dispose());
    super.dispose();
  }

  void _setDraftText(String title, String goal) {
    _savedTitle = title;
    _savedGoal = goal;
    _title.text = title;
    _goal.text = goal;
  }

  void _applySavedDraft(FvLiveDraftSaved draft) {
    if (!mounted ||
        draft.accountId != widget.identity.id ||
        _title.text != _savedTitle ||
        _goal.text != _savedGoal ||
        _previewController != null ||
        _previewInitialization != null ||
        _permissionProbe != null ||
        _confirmingLive ||
        _liveBusy) {
      return;
    }
    _draftRevision++;
    _setDraftText(draft.title, draft.goal);
    if (_loadingDraft) setState(() => _loadingDraft = false);
  }

  Future<void> _loadDraft() async {
    final accountId = widget.identity.id;
    final revision = _draftRevision;
    try {
      final draft = await widget.liveBackend.loadLiveDraft(accountId);
      if (!mounted ||
          widget.identity.id != accountId ||
          revision != _draftRevision) {
        return;
      }
      _setDraftText(draft.title, draft.goal);
    } catch (_) {
      // Draft recovery never blocks Live setup.
    } finally {
      if (mounted && widget.identity.id == accountId && _loadingDraft) {
        setState(() => _loadingDraft = false);
      }
    }
  }

  Future<void> _resetLiveSetupAfterEnd() async {
    try {
      await widget.liveBackend.saveLiveDraft(
        userId: widget.identity.id,
        draft: FvLiveDraft.empty,
      );
    } catch (_) {
      // The creator must still be able to leave the ended Live cleanly.
    }
    if (!mounted) return;
    _savedTitle = '';
    _savedGoal = '';
    _title.clear();
    _goal.clear();
    setState(() => _error = null);
  }

  Future<void> _verifyCameraAccess() async {
    final cameras = await availableCameras();
    if (cameras.isEmpty) throw StateError('no-camera-available');

    CameraDescription selected = cameras.first;
    for (final camera in cameras) {
      if (camera.lensDirection == CameraLensDirection.front) {
        selected = camera;
        break;
      }
    }

    final controller = CameraController(
      selected,
      ResolutionPreset.high,
      enableAudio: true,
    );
    _permissionProbe = controller;
    try {
      await controller.initialize();
    } catch (_) {
      // Initialization can fail after the platform allocates a camera.
      // Release it before retrying, without hiding the permission failure.
      try {
        await _releasePermissionProbe(controller);
      } catch (_) {
        // Some platforms already released a failed camera internally.
      }
      rethrow;
    }
    await _releasePermissionProbe(controller);
  }

  Future<void> _releasePermissionProbe(CameraController controller) async {
    // Widget disposal has already taken ownership if the route closed.
    if (!identical(_permissionProbe, controller)) return;
    _permissionProbe = null;
    await controller.dispose();
  }

  // Preview is opt-in: the Live tab lives inside an IndexedStack, so camera
  // permission must never be requested simply because the app has launched.
  Future<void> _startPreview() async {
    if (_liveBusy || _previewController?.value.isInitialized == true) return;
    final pending = _previewInitialization;
    if (pending != null) {
      await pending;
      return;
    }
    final task = _initializePreview();
    _previewInitialization = task;
    try {
      await task;
    } finally {
      _previewInitialization = null;
    }
  }

  Future<void> _initializePreview() async {
    CameraController? controller;
    try {
      final cameras = await availableCameras();
      if (cameras.isEmpty) throw StateError('no-camera-available');
      var selected = cameras.first;
      for (final camera in cameras) {
        if (camera.lensDirection == CameraLensDirection.front) {
          selected = camera;
          break;
        }
      }
      controller = CameraController(
        selected,
        ResolutionPreset.medium,
        enableAudio: false,
      );
      _previewController = controller;
      await controller.initialize();
      if (!mounted || _liveBusy) {
        _previewController = null;
        await controller.dispose();
        return;
      }
      setState(() => _previewError = null);
    } catch (_) {
      if (_previewController == controller) _previewController = null;
      if (controller != null) {
        try {
          await controller.dispose();
        } catch (_) {}
      }
      if (mounted) {
        setState(
          () => _previewError =
              'Camera preview is unavailable. Check camera permission.',
        );
      }
    }
  }

  Future<void> _stopPreview() async {
    try {
      await _previewInitialization;
    } catch (_) {}
    final controller = _previewController;
    _previewController = null;
    if (controller != null) await controller.dispose();
    if (mounted) setState(() {});
  }

  Future<bool> _confirmGoLive() async {
    final confirmed = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Go live now?'),
        content: const Text(
          'Fameverse will turn on your camera and microphone and open this room to viewers.',
        ),
        actions: [
          TextButton(
            key: const Key('cancel-go-live-confirmation'),
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Not yet'),
          ),
          FilledButton(
            key: const Key('confirm-go-live'),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFFFF315F),
            ),
            child: const Text('Go Live'),
          ),
        ],
      ),
    );
    return confirmed == true;
  }

  Future<void> _goLive() async {
    if (_liveBusy || _confirmingLive) return;
    if (_title.text.trim().isEmpty) {
      setState(() => _error = 'Add a live title before you go live.');
      return;
    }

    _confirmingLive = true;
    final bool confirmed;
    try {
      confirmed = await _confirmGoLive();
    } finally {
      _confirmingLive = false;
    }
    if (!confirmed || !mounted) return;

    setState(() {
      _liveBusy = true;
      _error = null;
    });

    FvLiveRoom? room;
    try {
      final draft = FvLiveDraft(
        title: _title.text,
        goal: _goal.text,
        wishlistGiftIds: const [],
      );
      await widget.liveBackend.saveLiveDraft(
        userId: widget.identity.id,
        draft: draft,
      );

      // Release the preview before Stream Video acquires the camera.
      await _stopPreview();
      // Request/check both camera and microphone before any Live room is opened.
      await _verifyCameraAccess();

      room = await widget.liveBackend.startLiveRoom(
        identity: widget.identity,
        profile: widget.profile,
        title: _title.text,
        goal: _goal.text,
        wishlistGiftIds: const [],
      );
      final credentials = await widget.liveBackend.issueLiveCredentials(
        roomId: room.id,
        role: 'host',
      );
      if (!mounted) {
        // The room was created, but navigation never opened. Close it
        // immediately instead of leaving a ghost Live room in discovery.
        await widget.liveBackend.endLiveRoom(
          roomId: room.id,
          hostUserId: widget.identity.id,
        );
        return;
      }

      final ended = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          fullscreenDialog: true,
          builder: (context) => NativeHostLiveScreen(
            liveBackend: widget.liveBackend,
            identity: widget.identity,
            room: room!,
            credentials: credentials,
          ),
        ),
      );
      if (!mounted) return;

      if (ended == true) {
        await _resetLiveSetupAfterEnd();
      }
      await widget.onLiveEnded();
      if (ended == true && mounted) {
        await _showLastLiveSummary();
      }
    } catch (error) {
      if (room != null) {
        try {
          await widget.liveBackend.endLiveRoom(
            roomId: room.id,
            hostUserId: widget.identity.id,
          );
        } catch (_) {}
      }
      if (!mounted) return;

      final text = error.toString().toLowerCase();
      setState(() {
        if (text.contains('stream-not-configured')) {
          _error = 'Stream Video server credentials are not configured.';
        } else if (text.contains('permission') || text.contains('denied')) {
          _error =
              'Camera or microphone permission is off. Allow access in iPhone Settings.';
        } else if (text.contains('no-camera')) {
          _error = 'No camera was found on this device.';
        } else {
          _error = 'Could not start your live right now. Please try again.';
        }
      });
    } finally {
      if (mounted) setState(() => _liveBusy = false);
    }
  }

  Future<void> _showLastLiveSummary() async {
    try {
      final history = await widget.liveBackend.loadCreatorLiveHistory(limit: 1);
      if (!mounted || history.isEmpty) return;
      await Navigator.of(context).push<void>(
        MaterialPageRoute(
          fullscreenDialog: true,
          builder: (context) => _NativeLiveSummaryScreen(live: history.first),
        ),
      );
    } catch (_) {
      // A summary failure never traps the creator after ending Live.
    }
  }

  @override
  Widget build(BuildContext context) => _buildSetup(context);
}
