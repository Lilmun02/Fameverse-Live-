import 'package:fameverse_live/features/live/fv_live_coin_funding.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('funding amounts come from separate server buckets', () {
    final value = FvLiveCoinFunding.fromRpc([
      {'cash_backed_coins': 250, 'promo_coins': 750, 'total_balance': 1000},
    ]);
    expect(value.gold, 250);
    expect(value.silver, 750);
  });

  test('invalid or unreconciled totals are never labelled as cash', () {
    for (final raw in [
      {'cash_backed_coins': 250, 'promo_coins': 750, 'total_balance': 999},
      {'cash_backed_coins': -1, 'promo_coins': 1, 'total_balance': 0},
      {'total_balance': 1000},
      <dynamic>[],
    ]) {
      expect(() => FvLiveCoinFunding.fromRpc(raw), throwsFormatException);
    }
  });

  testWidgets('QA tray shows separate balances, not a combined spend total', (
    tester,
  ) async {
    final value = FvLiveCoinFunding.fromRpc({
      'cash_backed_coins': 250,
      'promo_coins': 750,
      'total_balance': 1000,
    });
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FvLiveCoinFundingHeader(
            funding: Future.value(value),
            qaOnly: true,
            onRefresh: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Gold 250'), findsOneWidget);
    expect(find.text('Silver 750'), findsOneWidget);
    expect(find.text('QA gifts use silver coins only.'), findsOneWidget);
    expect(find.text('1000'), findsNothing);
  });
}
