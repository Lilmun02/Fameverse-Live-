import 'dart:async';

import 'package:fameverse_live/features/live/native_live_rankings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('refreshes at UTC midnight and discards older requests', (
    tester,
  ) async {
    var now = DateTime.parse('2026-12-05T18:59:58-05:00');
    final requests = <Completer<Object?>>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NativeLiveRankingsSheet(
            now: () => now,
            loadRankings: (_, __) {
              final result = Completer<Object?>();
              requests.add(result);
              return result.future;
            },
          ),
        ),
      ),
    );
    expect(find.textContaining('Resets in 00:00:02'), findsOneWidget);
    expect(requests, hasLength(1));

    now = DateTime.utc(2026, 12, 5, 23, 59, 59);
    await tester.pump(const Duration(seconds: 1));
    expect(find.textContaining('Resets in 00:00:01'), findsOneWidget);

    now = DateTime.utc(2026, 12, 6);
    await tester.pump(const Duration(seconds: 1));
    expect(find.textContaining('Resets in 24:00:00'), findsOneWidget);
    expect(requests, hasLength(2));
    requests[1].complete([]);
    await tester.pump();
    requests[0].complete([
      {
        'rank_position': 1,
        'user_id': 'stale',
        'display_name': 'Prior window',
        'score': 50,
      },
    ]);
    await tester.pump();
    expect(find.text('Prior window'), findsNothing);

    await tester.tap(find.byKey(const Key('fameboard-window-7d')));
    await tester.pump();
    expect(find.textContaining('Resets in 168:00:00'), findsOneWidget);
    expect(requests, hasLength(3));
    requests.last.complete([]);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 2));
    expect(requests, hasLength(3));
  });

  testWidgets('pauses countdown in background and refreshes on resume', (
    tester,
  ) async {
    var now = DateTime.utc(2026, 12, 5, 23, 59, 59);
    var requests = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NativeLiveRankingsSheet(
            now: () => now,
            loadRankings: (_, __) async {
              requests++;
              return [];
            },
          ),
        ),
      ),
    );
    await tester.pump();
    expect(requests, 1);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    now = DateTime.utc(2026, 12, 6);
    await tester.pump(const Duration(seconds: 3));
    expect(requests, 1);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(requests, 2);
    expect(find.textContaining('Resets in 24:00:00'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
