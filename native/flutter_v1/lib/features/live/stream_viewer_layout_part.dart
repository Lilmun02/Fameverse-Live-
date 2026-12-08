part of 'stream_viewer_live_screen.dart';

mixin _ViewerLayout on _ViewerStateBase {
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
        body: GestureDetector(
          behavior: HitTestBehavior.translucent,
          onTapDown: (_) => _tapStage(),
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
              FvOwnerBroadcastOverlay(
                room: widget.room,
                isHost: false,
                call: call,
                fameTaps: _fameTaps,
                messages: _chat,
                comment: _comment,
                keyboardVisible: keyboardVisible,
                cohostCameraHeight: cohostActive ? cohostCameraHeight + 32 : 0,
                onProfile: _showProfileSheet,
                onRankings: () => unawaited(showNativeLiveRankings(context)),
                onViewers: call == null ? null : _showViewerSheet,
                onTaps: call == null
                    ? null
                    : () => _showViewerSheet(taps: true),
                onClose: _leaving ? null : _leave,
                onSend: _postComment,
                onMenu: _showFMenu,
                showGiftActions: true,
                onGift: _walletReady ? _showGiftTray : null,
                onFollow:
                    _followBusy || widget.room.hostUserId == widget.identity.id
                    ? null
                    : _toggleFollow,
                following: _following,
                onCommentProfile: (id) => unawaited(_showCommentProfile(id)),
                status:
                    _error ??
                    (_connecting
                        ? 'Joining live…'
                        : _selfCohostState == 'connecting'
                        ? 'Connecting co-host camera…'
                        : _selfCohostState == 'requested'
                        ? 'Co-host request pending…'
                        : null),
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
