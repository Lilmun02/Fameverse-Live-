part of 'fv_owner_broadcast_overlay.dart';

class _FvBroadcastStatChip extends StatelessWidget {
  const _FvBroadcastStatChip({
    required this.icon,
    required this.label,
    this.onTap,
    super.key,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 3),
          decoration: BoxDecoration(
            color: FvOwnerBroadcastOverlay._glass,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: FvOwnerBroadcastOverlay._line),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 11, color: const Color(0xFFB98CFF)),
              const SizedBox(width: 2),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 10),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

Widget _fvBroadcastCircle({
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
