import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Funding provenance, never inferred from account role or a combined wallet.
class FvLiveCoinFunding {
  const FvLiveCoinFunding._({required this.gold, required this.silver});

  final int gold;
  final int silver;

  factory FvLiveCoinFunding.fromRpc(dynamic raw) {
    final row = raw is List && raw.length == 1 ? raw.single : raw;
    if (row is! Map) throw const FormatException('Funding data unavailable');
    int amount(String key) {
      final value = row[key];
      if (value is! int || value < 0) {
        throw const FormatException('Invalid funding amount');
      }
      return value;
    }

    final gold = amount('cash_backed_coins');
    final silver = amount('promo_coins');
    if (gold + silver != amount('total_balance')) {
      throw const FormatException('Funding balance mismatch');
    }
    return FvLiveCoinFunding._(gold: gold, silver: silver);
  }
}

Future<FvLiveCoinFunding> fvLoadOwnCoinFunding(String expectedUserId) async {
  final client = Supabase.instance.client;
  if (client.auth.currentUser?.id != expectedUserId) {
    throw StateError('Wallet identity changed');
  }
  final raw = await client
      .rpc('get_my_coin_funding_breakdown')
      .timeout(const Duration(seconds: 8));
  if (client.auth.currentUser?.id != expectedUserId) {
    throw StateError('Wallet identity changed');
  }
  return FvLiveCoinFunding.fromRpc(raw);
}

class FvLiveCoinFundingHeader extends StatelessWidget {
  const FvLiveCoinFundingHeader({
    required this.funding,
    required this.qaOnly,
    required this.onRefresh,
    super.key,
  });

  final Future<FvLiveCoinFunding>? funding;
  final bool qaOnly;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<FvLiveCoinFunding>(
      future: funding,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Text('Checking coin balances…');
        }
        final value = snapshot.data;
        if (snapshot.hasError || value == null) {
          return Row(
            children: [
              const Expanded(child: Text('Coin balances unavailable')),
              TextButton(onPressed: onRefresh, child: const Text('Retry')),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              spacing: 12,
              runSpacing: 4,
              children: [
                _balance('Gold', value.gold, const Color(0xFFEAB64A)),
                _balance('Silver', value.silver, const Color(0xFFB9BDC8)),
              ],
            ),
            if (qaOnly)
              const Text(
                'QA gifts use silver coins only.',
                style: TextStyle(fontSize: 11, color: Color(0xFFB9BDC8)),
              ),
          ],
        );
      },
    );
  }

  Widget _balance(String name, int value, Color color) {
    return Row(
      key: Key('live-coin-funding-$name'),
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 12,
          height: 12,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        const SizedBox(width: 5),
        Text(
          '$name $value',
          style: TextStyle(color: color, fontWeight: FontWeight.w800),
        ),
      ],
    );
  }
}
