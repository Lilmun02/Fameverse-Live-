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
                                        child: GestureDetector(
                                          onTap: _showProfileSheet,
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
                            text: '$_fameTaps',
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
                        if (_error != null)
                          FvLiveStatusCard(
                            icon: Icons.error_outline_rounded,
                            text: _error!,
                          ),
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
                              onProfileTap: (userId) =>
                                  unawaited(_showCommentProfile(userId)),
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
                              onProfileTap: (userId) =>
                                  unawaited(_showCommentProfile(userId)),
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
