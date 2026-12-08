import 'package:flutter/material.dart';
import 'package:stream_video_flutter/stream_video_flutter.dart';

void fvRequireSuccess<T>(Result<T> result, String message) {
  if (result.isFailure) {
    throw StateError('$message: ${result.getErrorOrNull()}');
  }
}

String fvFriendlyError(Object error) {
  final text = error.toString();
  if (text.contains('stream-not-configured')) {
    return 'Stream Video credentials are not configured yet.';
  }
  if (text.toLowerCase().contains('permission')) {
    return 'Check camera and microphone permissions in Settings.';
  }
  return 'Please try again.';
}

class FvLiveGradient extends StatelessWidget {
  const FvLiveGradient({super.key});

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            Colors.black.withValues(alpha: .55),
            Colors.transparent,
            Colors.black.withValues(alpha: .92),
          ],
          stops: const [0, .42, 1],
        ),
      ),
    );
  }
}

class FvLiveBadge extends StatelessWidget {
  const FvLiveBadge({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFF6E2CCB),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: const Color(0xFFB86BFF), width: 1.2),
        boxShadow: const [BoxShadow(color: Color(0x668E4DFF), blurRadius: 9)],
      ),
      child: const Text(
        'LIVE',
        style: TextStyle(
          fontSize: 9,
          fontWeight: FontWeight.w900,
          letterSpacing: .7,
        ),
      ),
    );
  }
}

class FvLiveBackground extends StatelessWidget {
  const FvLiveBackground({this.icon = Icons.wifi_tethering_rounded, super.key});

  final IconData icon;

  bool get _cameraOff => icon == Icons.videocam_off_rounded;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: RadialGradient(
          center: Alignment(.55, -.35),
          radius: 1.15,
          colors: [Color(0xFF2A103F), Color(0xFF100914), Colors.black],
        ),
      ),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: _cameraOff ? 48 : 42,
              color: Colors.white.withValues(alpha: _cameraOff ? .32 : .2),
            ),
            if (_cameraOff) ...[
              const SizedBox(height: 12),
              const Text(
                'Camera off',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 16,
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 3),
              const Text(
                'Your microphone can stay on.',
                style: TextStyle(color: Color(0xFFBEB4C5), fontSize: 11),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class FvLiveStatusCard extends StatelessWidget {
  const FvLiveStatusCard({required this.icon, required this.text, super.key});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        constraints: const BoxConstraints(maxWidth: 235),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        decoration: BoxDecoration(
          color: Colors.black.withValues(alpha: .46),
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: Colors.white10),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: const Color(0xFFEADDFC)),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class FvRoundLiveButton extends StatelessWidget {
  const FvRoundLiveButton({
    required this.icon,
    required this.label,
    required this.onPressed,
    this.keyValue,
    super.key,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final Key? keyValue;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton.filledTonal(
          key: keyValue,
          onPressed: onPressed,
          icon: Icon(icon),
          style: IconButton.styleFrom(minimumSize: const Size(46, 46)),
        ),
        const SizedBox(height: 3),
        Text(label, style: const TextStyle(fontSize: 10)),
      ],
    );
  }
}

class FvLiveCommentComposer extends StatelessWidget {
  const FvLiveCommentComposer({
    required this.controller,
    required this.hintText,
    this.onSend,
    super.key,
  });

  final TextEditingController controller;
  final String hintText;
  final VoidCallback? onSend;

  @override
  Widget build(BuildContext context) {
    return TextField(
      key: const Key('live-multiline-comment-composer'),
      controller: controller,
      maxLength: 160,
      minLines: 1,
      maxLines: 3,
      keyboardType: TextInputType.multiline,
      textInputAction: TextInputAction.newline,
      style: const TextStyle(fontSize: 15, height: 1.28),
      decoration: InputDecoration(
        hintText: hintText,
        suffixIcon: onSend == null
            ? null
            : IconButton(
                key: const Key('broadcast-send-comment'),
                tooltip: 'Send comment',
                onPressed: onSend,
                icon: const Icon(Icons.send_rounded, size: 18),
              ),
        suffixIconConstraints: const BoxConstraints(
          minWidth: 36,
          minHeight: 36,
        ),
        counterText: '',
        isDense: true,
        filled: true,
        fillColor: const Color(0xC70C0810),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 15,
          vertical: 12,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(24),
          borderSide: const BorderSide(color: Color(0xFF4B365B)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(24),
          borderSide: const BorderSide(color: Color(0xFF4B365B)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(24),
          borderSide: const BorderSide(color: Color(0xFF9B55FF), width: 1.4),
        ),
      ),
    );
  }
}

class FvFameActionButton extends StatelessWidget {
  const FvFameActionButton({
    required this.onPressed,
    this.keyValue,
    this.tooltip = 'Live actions',
    super.key,
  });

  final VoidCallback? onPressed;
  final Key? keyValue;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 50,
      height: 50,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: const RadialGradient(
          colors: [Color(0xFF8238E4), Color(0xFF29103D)],
        ),
        border: Border.all(color: const Color(0xFFC36FFF), width: 1.8),
        boxShadow: const [
          BoxShadow(color: Color(0x998E4DFF), blurRadius: 16, spreadRadius: 1),
        ],
      ),
      child: IconButton(
        key: keyValue,
        onPressed: onPressed,
        tooltip: tooltip,
        icon: const Text(
          'F',
          style: TextStyle(
            color: Color(0xFFE1B5FF),
            fontSize: 21,
            fontWeight: FontWeight.w900,
            fontStyle: FontStyle.italic,
          ),
        ),
      ),
    );
  }
}

class FvLiveChatProfileScope extends InheritedWidget {
  const FvLiveChatProfileScope({
    required this.onProfileTap,
    required super.child,
    super.key,
  });

  final ValueChanged<String> onProfileTap;

  static ValueChanged<String>? callbackOf(BuildContext context) => context
      .dependOnInheritedWidgetOfExactType<FvLiveChatProfileScope>()
      ?.onProfileTap;

  @override
  bool updateShouldNotify(FvLiveChatProfileScope oldWidget) =>
      onProfileTap != oldWidget.onProfileTap;
}

class FvLiveChatList extends StatelessWidget {
  const FvLiveChatList({required this.messages, this.onProfileTap, super.key});

  final List<dynamic> messages;
  final ValueChanged<String>? onProfileTap;

  @override
  Widget build(BuildContext context) {
    final profileTap =
        onProfileTap ?? FvLiveChatProfileScope.callbackOf(context);
    final visible = messages.length > 6
        ? messages.sublist(messages.length - 6)
        : messages;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: visible.map((dynamic raw) {
        final user = (raw.user as String).trim();
        final text = (raw.text as String).trim();
        final level = raw.gifterLevel as int;
        final kind = raw.kind as String;
        final initial = user.isEmpty
            ? 'F'
            : user.characters.first.toUpperCase();
        final isGift = kind == 'gift';
        final userId = profileTap == null ? null : raw.userId as String?;

        return GestureDetector(
          onTap: userId == null || userId.isEmpty
              ? null
              : () => profileTap?.call(userId),
          child: Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Container(
              key: isGift ? const Key('v2-highlighted-gift-chat') : null,
              padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 2),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [Color(0xFF8E4DFF), Color(0xFF3C1A5A)],
                      ),
                      border: Border.all(color: const Color(0xFFB478FF)),
                    ),
                    child: Center(
                      child: Text(
                        initial,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                user.isEmpty ? 'Fameverse viewer' : user,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                            ),
                            if (level > 1) ...[
                              const SizedBox(width: 7),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 7,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xFF6E32B9),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: const Color(0xFFAF6DFF),
                                    width: .8,
                                  ),
                                ),
                                child: Text(
                                  'Lv. $level',
                                  style: const TextStyle(
                                    fontSize: 9,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 3),
                        Text(
                          text,
                          style: TextStyle(
                            color: isGift
                                ? const Color(0xFFFFD8FF)
                                : const Color(0xFFF5EFF8),
                            fontSize: 15,
                            decoration: TextDecoration.none,
                            height: 1.3,
                            fontWeight: isGift
                                ? FontWeight.w700
                                : FontWeight.w500,
                            shadows: const [
                              Shadow(color: Colors.black, blurRadius: 7),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      }).toList(),
    );
  }
}
