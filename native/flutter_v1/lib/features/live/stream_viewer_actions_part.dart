part of 'stream_viewer_live_screen.dart';

mixin _ViewerActions on _ViewerStateBase {
  Future<void> _shareLive() async {
    final payload =
        'Fameverse Live · ${widget.room.host.displayName} · ${widget.room.title}\nRoom: ${widget.room.id}';
    await Clipboard.setData(ClipboardData(text: payload));
    if (mounted) _showMessage('Live room details copied.');
  }

  @override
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

  @override
  Future<void> _showCommentProfile(String userId) async {
    try {
      final profile = userId == widget.identity.id
          ? widget.viewerProfile
          : userId == widget.room.hostUserId
          ? widget.room.host
          : await widget.backend.loadProfile(userId);
      if (!mounted || _leaving || profile == null) return;
      await showNativeLiveProfileSheet(
        context: context,
        liveBackend: widget.liveBackend,
        backend: widget.backend,
        identity: widget.identity,
        roomId: widget.room.id,
        profile: profile,
        onFollowingChanged: userId == widget.room.hostUserId
            ? (following) {
                if (mounted) setState(() => _following = following);
              }
            : null,
      );
    } catch (_) {
      if (mounted) _showMessage('Profile could not load.');
    }
  }

  @override
  void _showViewerSheet({bool taps = false}) {
    final call = _call;
    if (call == null) return;
    showFvLiveStatsSheet(
      context: context,
      call: call,
      hostUserId: widget.room.hostUserId,
      initialTaps: taps,
      readTaps: () => _fameTaps,
    );
  }

  bool get _canManuallyRecover =>
      !_connecting &&
      !_leaving &&
      !_manualRecoveryBusy &&
      !_selfIsCohost &&
      _selfCohostState == null;

  Future<void> _recoverConnection() async {
    if (!_canManuallyRecover) return;
    setState(() => _manualRecoveryBusy = true);
    try {
      // Never start another call until the backend confirms this room is live.
      final rooms = await widget.backend
          .listActiveLiveRooms(excludeUserId: widget.identity.id)
          .timeout(const Duration(seconds: 8));
      if (!mounted || _leaving || _selfIsCohost || _selfCohostState != null) {
        return;
      }
      FvLiveRoom? currentRoom;
      for (final room in rooms) {
        if (room.id == widget.room.id) {
          currentRoom = room;
          break;
        }
      }
      if (currentRoom == null) {
        final backend = widget.backend;
        if (backend is FvLiveRoomRecoveryBackend) {
          final recoveryBackend = backend as FvLiveRoomRecoveryBackend;
          final availability = await recoveryBackend
              .checkLiveRoomForRecovery(
                roomId: widget.room.id,
                hostUserId: widget.room.hostUserId,
              )
              .timeout(const Duration(seconds: 8));
          if (!mounted ||
              _leaving ||
              _selfIsCohost ||
              _selfCohostState != null) {
            return;
          }
          if (availability == FvLiveRecoveryAvailability.stale) {
            _showMessage('Host connection is recovering. Try again shortly.');
            return;
          }
          if (availability == FvLiveRecoveryAvailability.active) {
            currentRoom = widget.room;
          }
        }
        if (currentRoom == null) {
          _exitEndedLive();
          return;
        }
      }

      // Retire the existing one-shot viewer state before starting a new one.
      setState(() => _leaving = true);
      _tapSync.stop();
      _queueTapBuffer();
      unawaited(_drainTapQueue());
      await _disposeTransport();
      if (!mounted) return;
      final recoverFeed = widget.onRecoverFeed;
      if (recoverFeed != null) {
        recoverFeed();
        return;
      }
      if (!context.mounted) return;
      unawaited(
        Navigator.of(context).pushReplacement<void, void>(
          MaterialPageRoute(
            builder: (_) => NativeViewerLiveScreen(
              backend: widget.backend,
              liveBackend: widget.liveBackend,
              identity: widget.identity,
              viewerProfile: widget.viewerProfile,
              room: currentRoom!,
            ),
          ),
        ),
      );
    } catch (_) {
      if (mounted) {
        if (_leaving) {
          _schedulePop();
        } else {
          _showMessage('Connection could not recover. Try again.');
        }
      }
    } finally {
      if (mounted) setState(() => _manualRecoveryBusy = false);
    }
  }

  @override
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
              if (!_selfIsCohost && _selfCohostState == null)
                ListTile(
                  key: const Key('viewer-recover-connection'),
                  leading: const Icon(Icons.wifi_tethering_rounded),
                  title: const Text('Recover Connection'),
                  onTap: _canManuallyRecover
                      ? () {
                          Navigator.of(context).pop();
                          unawaited(_recoverConnection());
                        }
                      : null,
                ),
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
                        unawaited(_deactivateSelfCohost(notify: true));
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
}
