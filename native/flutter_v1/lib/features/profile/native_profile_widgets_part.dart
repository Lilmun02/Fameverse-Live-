part of 'native_profile_build23.dart';

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.children});
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 4),
          child: Text(
            title,
            style: const TextStyle(
              color: Color(0xFF8D8191),
              fontSize: 11,
              fontWeight: FontWeight.w900,
              letterSpacing: 1.15,
            ),
          ),
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            color: const Color(0xFF151417),
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: const Color(0xFF2B242E)),
          ),
          child: Column(children: children),
        ),
      ],
    );
  }
}

class _RowItem extends StatelessWidget {
  const _RowItem({
    required this.label,
    required this.value,
    required this.icon,
    required this.onTap,
    this.danger = false,
  });

  final String label;
  final String value;
  final IconData icon;
  final VoidCallback? onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(22),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 13, 11, 13),
        child: Row(
          children: [
            Container(
              width: 39,
              height: 39,
              decoration: BoxDecoration(
                color: danger
                    ? const Color(0xFF34171E)
                    : const Color(0xFF291833),
                borderRadius: BorderRadius.circular(13),
              ),
              child: Icon(
                icon,
                size: 19,
                color: danger
                    ? const Color(0xFFFF8C9B)
                    : const Color(0xFFC992F1),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    style: TextStyle(
                      fontWeight: FontWeight.w900,
                      color: danger ? const Color(0xFFFFB3BC) : null,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    value,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Color(0xFF9E939F),
                      fontSize: 11,
                      height: 1.3,
                    ),
                  ),
                ],
              ),
            ),
            if (onTap != null) const Icon(Icons.chevron_right_rounded),
          ],
        ),
      ),
    );
  }
}

class _Build23VerificationBadge extends StatefulWidget {
  const _Build23VerificationBadge({
    required this.userId,
    required this.isOwner,
  });

  final String userId;
  final bool isOwner;

  @override
  State<_Build23VerificationBadge> createState() =>
      _Build23VerificationBadgeState();
}

class _Build23VerificationBadgeState extends State<_Build23VerificationBadge> {
  bool _verified = false;

  @override
  void initState() {
    super.initState();
    if (!widget.isOwner) _loadVerification();
  }

  @override
  void didUpdateWidget(covariant _Build23VerificationBadge oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId ||
        oldWidget.isOwner != widget.isOwner) {
      if (widget.isOwner) {
        _verified = false;
      } else {
        _loadVerification();
      }
    }
  }

  Future<void> _loadVerification() async {
    try {
      final row = await Supabase.instance.client
          .from('creator_verification_requests')
          .select('status')
          .eq('user_id', widget.userId)
          .maybeSingle();
      final verified =
          (row?['status'] as String?)?.trim().toLowerCase() == 'verified';
      if (mounted) setState(() => _verified = verified);
    } catch (_) {
      if (mounted) setState(() => _verified = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.isOwner) {
      return const Padding(
        padding: EdgeInsets.only(left: 6),
        child: Icon(
          Icons.workspace_premium_rounded,
          color: Color(0xFFFFD27D),
          size: 21,
        ),
      );
    }
    if (!_verified) return const SizedBox.shrink();
    return const Padding(
      padding: EdgeInsets.only(left: 6),
      child: Icon(Icons.verified_rounded, color: Color(0xFFA95AFF), size: 21),
    );
  }
}
