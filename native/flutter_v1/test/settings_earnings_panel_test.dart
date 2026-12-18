import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../lib/features/profile/settings_wallet_panels.dart';

void main() {
  testWidgets('Failed reads retry, zero is valid and Studio opens', (
    tester,
  ) async {
    var attempts = 0;
    var opened = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SizedBox(
            width: 270,
            child: SettingsEarnings(
              userId: 'a',
              destination: 'Creator Studio',
              onTap: () => opened++,
              load: (_) async {
                if (++attempts == 1) throw StateError('offline');
                return 0;
              },
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Earnings unavailable'), findsOneWidget);
    expect(find.text(r'$0.00'), findsNothing);
    await tester.tap(find.text('Retry earnings'));
    await tester.pumpAndSettle();
    expect(find.text(r'$0.00'), findsOneWidget);
    await tester.tap(find.text('Earnings'));
    expect(opened, 1);
    expect(attempts, 2);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Late earnings cannot cross accounts', (tester) async {
    final old = Completer<int?>();
    Widget screen(String id) => MaterialApp(
      home: Scaffold(
        body: SettingsEarnings(
          userId: id,
          destination: 'My Creator Account',
          onTap: () {},
          load: (key) => key == 'a' ? old.future : Future<int?>.value(123),
        ),
      ),
    );
    await tester.pumpWidget(screen('a'));
    await tester.pumpWidget(screen('b'));
    await tester.pumpAndSettle();
    old.complete(978);
    await tester.pumpAndSettle();
    expect(find.text(r'$1.23'), findsOneWidget);
    expect(find.text(r'$9.78'), findsNothing);
  });
}
