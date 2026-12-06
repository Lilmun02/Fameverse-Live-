import 'dart:async';

import 'package:fameverse_live/features/live/fv_live_tap_sync.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('two connected clients converge on each committed batch once', (
    tester,
  ) async {
    var server = 0;
    final senderUpdates = <int>[];
    final receiverUpdates = <int>[];
    final sender = FvLiveTapSync(
      initialTotal: 0,
      loadTotal: () async => server,
      onTotal: senderUpdates.add,
    );
    final receiver = FvLiveTapSync(
      initialTotal: 0,
      loadTotal: () async => server,
      onTotal: receiverUpdates.add,
    );
    addTearDown(sender.stop);
    addTearDown(receiver.stop);
    sender.start();
    receiver.start();
    await tester.pump();
    server += 20;
    sender.acceptCommittedTotal(server);
    sender.acceptCommittedTotal(server);
    await tester.pump(const Duration(seconds: 1));
    expect(senderUpdates, [20]);
    expect(receiverUpdates, [20]);
    server += 20;
    sender.acceptCommittedTotal(server);
    await tester.pump(const Duration(seconds: 1));
    expect(senderUpdates, [20, 40]);
    expect(receiverUpdates, [20, 40]);
    sender.stop();
    receiver.stop();
  });

  testWidgets('another device sees committed taps without leaving the live', (
    tester,
  ) async {
    var server = 0;
    final received = <int>[];
    final sync = FvLiveTapSync(
      initialTotal: 0,
      loadTotal: () async => server,
      onTotal: received.add,
    );
    addTearDown(sync.stop);
    sync.start();
    await tester.pump();
    server = 20;
    await tester.pump(const Duration(seconds: 1));
    expect(received, [20]);
    server = 40;
    await tester.pump(const Duration(seconds: 1));
    expect(received, [20, 40]);
    sync.stop();
  });

  testWidgets('slow reads never overlap and stale totals cannot roll back', (
    tester,
  ) async {
    final pending = Completer<int>();
    var reads = 0;
    final received = <int>[];
    final sync = FvLiveTapSync(
      initialTotal: 0,
      loadTotal: () {
        reads++;
        return pending.future;
      },
      onTotal: received.add,
    );
    addTearDown(sync.stop);
    sync.start();
    sync.start();
    await tester.pump(const Duration(seconds: 3));
    expect(reads, 1);
    sync.acceptCommittedTotal(20);
    sync.acceptCommittedTotal(20);
    pending.complete(10);
    await tester.pump();
    expect(sync.total, 20);
    expect(received, [20]);
    sync.stop();
  });

  testWidgets('stopping ignores late responses and cancels periodic reads', (
    tester,
  ) async {
    final pending = Completer<int>();
    var reads = 0;
    final received = <int>[];
    final sync = FvLiveTapSync(
      initialTotal: 0,
      loadTotal: () {
        reads++;
        return pending.future;
      },
      onTotal: received.add,
    );
    addTearDown(sync.stop);
    sync.start();
    sync.stop();
    pending.complete(20);
    await tester.pump(const Duration(seconds: 4));
    expect(reads, 1);
    expect(received, isEmpty);
  });

  testWidgets('network failure preserves total and retries automatically', (
    tester,
  ) async {
    var reads = 0;
    final received = <int>[];
    final sync = FvLiveTapSync(
      initialTotal: 7,
      loadTotal: () async {
        if (++reads == 1) throw StateError('offline');
        return 27;
      },
      onTotal: received.add,
    );
    addTearDown(sync.stop);
    sync.start();
    await tester.pump();
    expect(sync.total, 7);
    await tester.pump(const Duration(seconds: 1));
    expect(received, [27]);
    sync.stop();
  });

  testWidgets('resume rejects the prior session result and catches up', (
    tester,
  ) async {
    final first = Completer<int>();
    var reads = 0;
    final received = <int>[];
    final sync = FvLiveTapSync(
      initialTotal: 0,
      loadTotal: () => ++reads == 1 ? first.future : Future.value(40),
      onTotal: received.add,
    );
    addTearDown(sync.stop);
    sync.start();
    sync.stop();
    sync.start();
    first.complete(20);
    await tester.pump();
    expect(reads, 2);
    expect(received, [40]);
    sync.stop();
  });
}
