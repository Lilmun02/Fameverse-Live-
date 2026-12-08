import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:stream_video_flutter/stream_video_flutter.dart';

import '../../data/fameverse_backend.dart';
import '../shell/fv_approved_design.dart';
import 'native_live_components.dart';
import 'stream_live_shared.dart';

/// Shared native broadcast overlay. The owner-saved HTML determines placement;
/// the two screens retain their own transport, permissions and action handlers.
class FvOwnerBroadcastOverlay extends StatelessWidget {
  const FvOwnerBroadcastOverlay({
    required this.room,
    required this.isHost,
    required this.call,
    required this.fameTaps,
    required this.messages,
    required this.comment,
    required this.keyboardVisible,
    required this.onProfile,
    required this.onRankings,
    required this.onViewers,
    this.onTaps,
    required this.onClose,
    required this.onSend,
    required this.onMenu,
    required this.showGiftActions,
    this.onGift,
    this.onFollow,
    this.following = false,
    this.onCommentProfile,
    this.status,
    this.cohostCameraHeight = 0,
    super.key,
  });

  final FvLiveRoom room;
  final bool isHost;
  final Call? call;
  final int fameTaps;
  final List<FvLiveChatMessage> messages;
  final TextEditingController comment;
  final bool keyboardVisible;
  final VoidCallback onProfile;
  final VoidCallback onRankings;
  final VoidCallback? onViewers;
  final VoidCallback? onTaps;
  final VoidCallback? onClose;
  final VoidCallback onSend;
  final VoidCallback onMenu;
  final bool showGiftActions;
  final VoidCallback? onGift;
  final VoidCallback? onFollow;
  final bool following;
  final ValueChanged<String>? onCommentProfile;
  final String? status;
  final double cohostCameraHeight;

  static const _glass = Color(0xA8140C1F);
  static const _line = Color(0x17FFFFFF);

  FvSavedLivePlacement _position(String name) => fvSavedLivePlacements[name]!;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: LayoutBuilder(
        builder: (context, bounds) {
          final w = bounds.maxWidth;
          final h = bounds.maxHeight;
          final actionSize = math.min(36.0, w * .105);
          final bottomY = math.max(
            0.0,
            math.min(h * _position('composer').y / 100, h - 52),
          );
          final chatTop = keyboardVisible
              ? math.min(math.max(85.0, h * .30), bottomY)
              : math.min(
                  math.max(h * _position('chat').y / 100, cohostCameraHeight),
                  math.max(0.0, bottomY - 80),
                );
          final chatHeight = math.max(
            0.0,
            math.min(
              keyboardVisible
                  ? bottomY - chatTop - 6
                  : h * .21 * _position('chat').scale,
              bottomY - chatTop - 6,
            ),
          );
          Widget place(
            String name,
            Widget child, {
            required double width,
            double? height,
            double? top,
          }) {
            final p = _position(name);
            final left = w * p.x / 100;
            return Positioned(
              left: left,
              top: top ?? h * p.y / 100,
              width: math.max(0.0, math.min(width, w - left)),
              height: height,
              child: child,
            );
          }

          final supporters = <String, FvLiveChatMessage>{};
          for (final message in messages.reversed) {
            final id = message.userId;
            if (message.kind != 'gift' ||
                id == null ||
                id.isEmpty ||
                id == room.hostUserId) {
              continue;
            }
            supporters.putIfAbsent(id, () => message);
            if (supporters.length == 5) break;
          }
          final profileTap =
              onCommentProfile ?? FvLiveChatProfileScope.callbackOf(context);

          return Stack(
            key: const Key('owner-saved-broadcast-layout'),
            children: [
              place(
                'host',
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.topLeft,
                  child: _hostBubble(),
                ),
                width: w * .49,
              ),
              if (supporters.isNotEmpty)
                place(
                  'supporters',
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: supporters.values.map((message) {
                        final name = message.user.trim();
                        return GestureDetector(
                          onTap: profileTap == null
                              ? null
                              : () => profileTap(message.userId!),
                          child: CircleAvatar(
                            radius: 11,
                            backgroundColor: const Color(0xFFC6AAFF),
                            foregroundColor: const Color(0xFF150A20),
                            child: Text(
                              name.isEmpty ? 'F' : name.characters.first,
                              style: const TextStyle(fontSize: 9),
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                  width: w * .17,
                ),
              place(
                'taps',
                _chip(
                  icon: Icons.local_fire_department_rounded,
                  label: 'F $fameTaps',
                  onTap: onTaps,
                ),
                width: w * .32,
                top: math.max(47.0, h * _position('taps').y / 100),
              ),
              place(
                'viewers',
                call == null
                    ? _chip(
                        icon: Icons.visibility_rounded,
                        label: '—',
                        onTap: onViewers,
                      )
                    : PartialCallStateBuilder<int>(
                        call: call!,
                        selector: (state) => state.callParticipants
                            .where((p) => p.userId != room.hostUserId)
                            .map((p) => p.userId)
                            .toSet()
                            .length,
                        builder: (context, count) => _chip(
                          icon: Icons.visibility_rounded,
                          label: '$count',
                          onTap: onViewers,
                        ),
                      ),
                width: w * .22,
              ),
              place(
                'close',
                _circle(
                  key: Key(isHost ? 'native-end-live' : 'viewer-leave-live'),
                  icon: Icons.close_rounded,
                  size: actionSize * _position('close').scale,
                  color: _glass,
                  tooltip: isHost ? 'End live' : 'Leave live',
                  onPressed: onClose,
                ),
                width: actionSize,
              ),
              if (chatHeight > 0)
                place(
                  'chat',
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (!keyboardVisible && status != null)
                        Text(
                          status!,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Color(0xFFD9C4FF),
                            fontSize: 12,
                          ),
                        ),
                      if (!keyboardVisible && room.goal.isNotEmpty)
                        Text(
                          'Goal · ${room.goal}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11),
                        ),
                      Expanded(
                        child: SingleChildScrollView(
                          reverse: true,
                          child: FvLiveChatList(
                            messages: messages,
                            onProfileTap: profileTap,
                          ),
                        ),
                      ),
                    ],
                  ),
                  width: w * .92,
                  top: chatTop,
                  height: chatHeight,
                ),
              place(
                'composer',
                FvLiveCommentComposer(
                  controller: comment,
                  hintText: 'Type…',
                  onSend: onSend,
                ),
                width: w * .45,
                top: bottomY,
              ),
              if (showGiftActions) ...[
                place(
                  'rose',
                  _circle(
                    key: const Key('broadcast-rose-button'),
                    rose: true,
                    size: actionSize,
                    color: const Color(0xFF332044),
                    tooltip: 'Rose gifts',
                    onPressed: onGift,
                  ),
                  width: actionSize,
                  top: bottomY + 3,
                ),
                place(
                  'gift',
                  _circle(
                    key: Key(
                      isHost ? 'owner-host-gift-button' : 'viewer-gift-button',
                    ),
                    icon: Icons.card_giftcard_rounded,
                    size: actionSize,
                    color: const Color(0x2E8A5CF6),
                    tooltip: 'Gifts',
                    onPressed: onGift,
                  ),
                  width: actionSize,
                  top: bottomY + 3,
                ),
              ],
              place(
                'menu',
                _circle(
                  key: Key(
                    isHost ? 'host-f-menu-button' : 'viewer-f-menu-button',
                  ),
                  size: actionSize,
                  color: const Color(0xFF743AC2),
                  tooltip: isHost ? 'Live controls' : 'Live actions',
                  onPressed: onMenu,
                ),
                width: actionSize,
                top: bottomY + 3,
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _hostBubble() {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: _glass,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: _line),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          GestureDetector(
            onTap: onProfile,
            child: NativeProfileAvatar(profile: room.host, radius: 17),
          ),
          const SizedBox(width: 8),
          SizedBox(
            width: 104,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                GestureDetector(
                  onTap: onProfile,
                  child: Text(
                    room.host.displayName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                GestureDetector(
                  key: Key(
                    isHost
                        ? 'host-live-rankings-left'
                        : 'viewer-live-rankings-button',
                  ),
                  onTap: onRankings,
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.emoji_events_rounded,
                        color: Color(0xFFEAB64A),
                        size: 12,
                      ),
                      SizedBox(width: 3),
                      Flexible(
                        child: Text(
                          'Rankings',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 10),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (!isHost)
            TextButton(
              onPressed: onFollow,
              style: TextButton.styleFrom(
                foregroundColor: const Color(0xFF1A0D07),
                backgroundColor: const Color(0xFFEAB64A),
                minimumSize: Size.zero,
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                padding: const EdgeInsets.symmetric(
                  horizontal: 11,
                  vertical: 5,
                ),
              ),
              child: Text(
                following ? 'Following' : 'Follow',
                style: const TextStyle(fontSize: 12),
              ),
            ),
        ],
      ),
    );
  }

  Widget _chip({
    required IconData icon,
    required String label,
    VoidCallback? onTap,
  }) {
    return Align(
      alignment: Alignment.centerLeft,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
          decoration: BoxDecoration(
            color: _glass,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: _line),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 14, color: const Color(0xFFB98CFF)),
              const SizedBox(width: 4),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 11),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _circle({
    required Key key,
    required double size,
    required Color color,
    required String tooltip,
    required VoidCallback? onPressed,
    IconData? icon,
    bool rose = false,
  }) {
    return SizedBox(
      width: size,
      height: size,
      child: IconButton(
        key: key,
        tooltip: tooltip,
        onPressed: onPressed,
        padding: EdgeInsets.zero,
        constraints: BoxConstraints.tightFor(width: size, height: size),
        style: IconButton.styleFrom(
          backgroundColor: color,
          foregroundColor: const Color(0xFFD4A0FF),
        ),
        icon: rose
            ? const Text('🌹', style: TextStyle(fontSize: 19))
            : icon == null
            ? const Text(
                'F',
                style: TextStyle(
                  fontFamily: 'Georgia',
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                  color: Colors.white,
                ),
              )
            : Icon(icon, size: 19),
      ),
    );
  }
}
