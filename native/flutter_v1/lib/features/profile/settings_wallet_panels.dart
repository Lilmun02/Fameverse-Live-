import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fameverse_creator_backend.dart';

class SettingsIdentity extends StatelessWidget {
  const SettingsIdentity({
    super.key,
    required this.name,
    required this.handle,
    required this.initial,
    required this.onEdit,
  });

  final String name;
  final String handle;
  final String initial;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: CircleAvatar(
        radius: 25,
        backgroundColor: const Color(0xFF54326F),
        foregroundColor: Colors.white,
        child: Text(initial),
      ),
      title: Text(
        name,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w800),
      ),
      subtitle: Text(handle, maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: const Icon(Icons.edit_outlined, color: Color(0xFFD5ACFF)),
      onTap: onEdit,
    );
  }
}

Future<int?> loadSettingsEarnings(String userId) async {
  final client = Supabase.instance.client;
  if (client.auth.currentUser?.id != userId) return null;
  final backend = SupabaseFameverseCreatorBackend(client);
  final summary = await backend.loadPayoutSummary();
  if (client.auth.currentUser?.id != userId ||
      identical(summary, FvCreatorPayoutSummary.empty)) {
    return null;
  }
  return summary.withdrawableCents;
}

class SettingsEarnings extends StatefulWidget {
  const SettingsEarnings({
    super.key,
    required this.userId,
    required this.onTap,
    required this.destination,
    this.load = loadSettingsEarnings,
  });

  final String userId;
  final VoidCallback onTap;
  final String destination;
  final Future<int?> Function(String) load;

  @override
  State<SettingsEarnings> createState() => _SettingsEarningsState();
}

class _SettingsEarningsState extends State<SettingsEarnings> {
  late Future<int?> _amount;

  @override
  void initState() {
    super.initState();
    _amount = widget.load(widget.userId);
  }

  @override
  void didUpdateWidget(SettingsEarnings oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.userId != oldWidget.userId) {
      _amount = widget.load(widget.userId);
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<int?>(
      key: ValueKey(widget.userId),
      future: _amount,
      builder: (context, snapshot) {
        final loading = snapshot.connectionState != ConnectionState.done;
        final cents = snapshot.data;
        final failed = !loading && cents == null;
        var amount = 'Loading earnings…';
        if (failed) {
          amount = 'Earnings unavailable';
        } else if (!loading && cents != null) {
          amount = '\$${(cents / 100).toStringAsFixed(2)}';
        }
        return Column(
          children: [
            WalletPanel(
              title: 'Earnings',
              amount: amount,
              detail: 'Withdrawable balance · ${widget.destination}',
              icon: Icons.account_balance_wallet_outlined,
              onTap: widget.onTap,
            ),
            if (failed)
              TextButton.icon(
                onPressed: () {
                  setState(() => _amount = widget.load(widget.userId));
                },
                icon: const Icon(Icons.refresh_rounded),
                label: const Text('Retry earnings'),
              ),
          ],
        );
      },
    );
  }
}

class WalletPanel extends StatelessWidget {
  const WalletPanel({
    super.key,
    required this.title,
    required this.amount,
    required this.detail,
    required this.icon,
    required this.onTap,
  });

  final String title;
  final String amount;
  final String detail;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(22),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(icon, size: 20, color: const Color(0xFFE4BEFF)),
                      const SizedBox(width: 8),
                      Flexible(child: Text(title)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    amount,
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    detail,
                    style: const TextStyle(color: Color(0xFFD3C6DC)),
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
