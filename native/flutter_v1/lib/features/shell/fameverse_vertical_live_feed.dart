import 'dart:async';

import 'package:flutter/material.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fameverse_live_backend.dart';
import '../live/stream_viewer_live_screen.dart';
import 'fv_approved_design.dart';

/// Browse rooms before explicitly joining real fullscreen video.
/// A room invitation is not a video preview.
class FameverseVerticalLiveFeed extends StatefulWidget {
  const FameverseVerticalLiveFeed({
    required this.backend,
    required this.liveBackend,
    required this.identity,
    required this.profile,
    required this.rooms,
    required this.followingIds,
    required this.onOpenDiscover,
    required this.onOpenStories,
    required this.onRefresh,
    this.onLiveJoined,
    super.key,
  });

  final FameverseBackend backend;
  final FameverseLiveBackend liveBackend;
  final FvIdentity identity;
  final FvProfile profile;
  final List<FvLiveRoom> rooms;
  final Set<String> followingIds;
  final VoidCallback onOpenDiscover;
  final VoidCallback onOpenStories;
  final Future<void> Function() onRefresh;
  final VoidCallback? onLiveJoined;

  @override
  State<FameverseVerticalLiveFeed> createState() =>
      _FameverseVerticalLiveFeedState();
}

class _FameverseVerticalLiveFeedState extends State<FameverseVerticalLiveFeed> {
  final PageController _pages = PageController();
  int _activeIndex = 0;
  String? _activeRoomId;
  String? _joinedRoomId;
  int _viewerGeneration = 0;

  List<FvLiveRoom> get _rooms {
    final rooms = widget.rooms.toList();
    rooms.sort((left, right) {
      final leftBoost = widget.followingIds.contains(left.hostUserId) ? 80 : 0;
      final rightBoost = widget.followingIds.contains(right.hostUserId)
          ? 80
          : 0;
      return (right.fameTaps + rightBoost).compareTo(left.fameTaps + leftBoost);
    });
    return rooms;
  }

  @override
  void didUpdateWidget(covariant FameverseVerticalLiveFeed oldWidget) {
    super.didUpdateWidget(oldWidget);
    final rooms = _rooms;
    if (rooms.isEmpty) {
      _activeRoomId = null;
      _joinedRoomId = null;
      _activeIndex = 0;
      return;
    }
    if (!rooms.any((room) => room.id == _joinedRoomId)) {
      _joinedRoomId = null;
    }
    final selected = rooms.indexWhere((room) => room.id == _activeRoomId);
    final next = selected >= 0
        ? selected
        : _activeIndex.clamp(0, rooms.length - 1).toInt();
    if (next != _activeIndex) {
      _activeIndex = next;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _pages.hasClients) _pages.jumpToPage(_activeIndex);
      });
    }
    _activeRoomId = rooms[_activeIndex].id;
  }

  void _onPageChanged(int index) {
    final rooms = _rooms;
    if (index < 0 || index >= rooms.length) return;
    setState(() {
      _activeIndex = index;
      if (_activeRoomId != rooms[index].id) _joinedRoomId = null;
      _activeRoomId = rooms[index].id;
    });
  }

  void _recoverRoom(String roomId) {
    if (!mounted || _joinedRoomId != roomId || _activeRoomId != roomId) {
      return;
    }
    setState(() => _viewerGeneration++);
  }

  void _onLeave() {
    if (!mounted) return;
    // Leaving or ending a live must never automatically rejoin.
    setState(() => _joinedRoomId = null);
    unawaited(widget.onRefresh());
  }

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final rooms = _rooms;
    if (rooms.isEmpty) {
      return ColoredBox(
        color: fvApprovedHomeBackground,
        child: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(30),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.live_tv_outlined,
                    size: 48,
                    color: Color(0xFFC18BEB),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'No creators are live yet',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 21, fontWeight: FontWeight.w900),
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Refresh to see who is live.',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),
                  TextButton.icon(
                    onPressed: widget.onRefresh,
                    icon: const Icon(Icons.refresh_rounded),
                    label: const Text('Refresh Live Feed'),
                  ),
                  TextButton(
                    onPressed: widget.onOpenStories,
                    child: const Text('Stories'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }
    if (_activeIndex >= rooms.length) _activeIndex = rooms.length - 1;
    _activeRoomId ??= rooms[_activeIndex].id;
    return Stack(
      key: const Key('home-fullscreen-live-feed'),
      fit: StackFit.expand,
      children: [
        // Retain Build 48 glyphs without restoring the removed controls.
        const Offstage(
          child: Row(
            children: [
              Icon(Icons.explore_rounded),
              Icon(Icons.swap_vert_rounded),
              Icon(Icons.auto_stories_rounded),
              Icon(Icons.arrow_upward_rounded),
              Icon(Icons.arrow_back_rounded),
              Icon(Icons.error_outline_rounded),
            ],
          ),
        ),
        PageView.builder(
          key: const Key('home-live-vertical-swiper'),
          controller: _pages,
          scrollDirection: Axis.vertical,
          itemCount: rooms.length,
          onPageChanged: _onPageChanged,
          itemBuilder: (context, index) {
            final room = rooms[index];
            // Adjacent pages must NOT join Stream simultaneously. Stream
            // Video uses a shared client that disconnects on route disposal.
            if (index != _activeIndex) {
              return ColoredBox(
                color: fvApprovedHomeBackground,
                child: Center(
                  child: Text(
                    room.hostDisplayName,
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              );
            }
            if (_joinedRoomId != room.id) {
              return _LiveRoomInvitation(
                room: room,
                onJoin: () => setState(() {
                  _joinedRoomId = room.id;
                  _viewerGeneration = 0;
                }),
              );
            }
            return NativeViewerLiveScreen(
              key: ValueKey('active-live-${room.id}-$_viewerGeneration'),
              backend: widget.backend,
              liveBackend: widget.liveBackend,
              identity: widget.identity,
              viewerProfile: widget.profile,
              room: room,
              onExitFeed: _onLeave,
              onRecoverFeed: () => _recoverRoom(room.id),
              onLiveJoined: _viewerGeneration == 0 ? widget.onLiveJoined : null,
            );
          },
        ),
        if (rooms.length > 1)
          const Positioned(
            top: 0,
            right: 0,
            left: 0,
            child: IgnorePointer(
              child: SafeArea(
                child: Align(
                  alignment: Alignment.topCenter,
                  child: Padding(
                    padding: EdgeInsets.only(top: 74),
                    child: Text(
                      'SWIPE TO BROWSE',
                      style: TextStyle(
                        color: Color(0xFFD8CEE0),
                        fontSize: 9,
                        letterSpacing: 1.2,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _LiveRoomInvitation extends StatelessWidget {
  const _LiveRoomInvitation({required this.room, required this.onJoin});

  final FvLiveRoom room;
  final VoidCallback onJoin;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: fvApprovedHomeBackground,
      child: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                CircleAvatar(
                  radius: 40,
                  foregroundImage: room.host.avatarUrl == null
                      ? null
                      : NetworkImage(room.host.avatarUrl!),
                  child: Text(room.host.initial),
                ),
                const SizedBox(height: 12),
                Text(
                  room.hostDisplayName,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(room.title, textAlign: TextAlign.center),
                const SizedBox(height: 18),
                FilledButton(
                  key: const Key('home-live-explicit-join'),
                  onPressed: onJoin,
                  child: const Text('Watch live'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
