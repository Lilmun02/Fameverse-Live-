part of 'stream_viewer_live_screen.dart';

mixin _ViewerCohost on _ViewerStateBase {
  @override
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

  @override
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

  @override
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

  @override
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

  @override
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

  @override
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

  @override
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
  @override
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

  @override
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

  @override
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

  @override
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

  @override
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
}
