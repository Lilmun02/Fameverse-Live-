import 'package:fameverse_live/features/live/native_live_components.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('browse-only tray has no send, custom amount or wallet actions', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NativeGiftTray(
            coins: 0,
            canRefill: false,
            onSend: null,
            onRefill: () async => throw StateError('Refill is not allowed'),
          ),
        ),
      ),
    );
    expect(find.text('Browse gifts while hosting.'), findsOneWidget);
    expect(find.textContaining('Send ·'), findsNothing);
    expect(find.text('Custom'), findsNothing);
    expect(find.text('+10K QA'), findsNothing);
    expect(find.text('Fame Coin balance'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('a caller with an eligible recipient keeps local send controls', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NativeGiftTray(
            coins: 10,
            canRefill: false,
            onSend: (gift, quantity) async => false,
            onRefill: () async => throw StateError('Refill is not allowed'),
          ),
        ),
      ),
    );
    expect(find.textContaining('Send ·'), findsOneWidget);
    expect(find.text('Custom'), findsOneWidget);
    expect(find.text('Browse gifts while hosting.'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
