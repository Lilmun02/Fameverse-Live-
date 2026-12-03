import 'dart:async';

import 'package:fameverse_live/data/fv_system_inbox_repository.dart';
import 'package:fameverse_live/features/profile/fameverse_inbox_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _account = 'fixture-account';

class _Notices implements FvSystemInboxRepository {
  List<FvSystemNotice> current = const [];
  Future<List<FvSystemNotice>>? pending;
  final requests = <String>[];

  @override
  Future<List<FvSystemNotice>> loadForUser(String userId) async {
    requests.add(userId);
    return pending ?? current;
  }
}

const _privateReceipt = FvSystemNotice(
  id: 'private-receipt',
  title: 'New private receipt',
  summary: 'From this account’s Inbox.',
);

void _background(WidgetTester tester) {
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
}

void _resume(WidgetTester tester) {
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
}

void main() {
  testWidgets('an open Inbox reloads new private receipts on actual resume', (
    tester,
  ) async {
    final repo = _Notices();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpWidget(
      MaterialApp(
        home: FameverseInboxScreen(userId: _account, repository: repo),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(_privateReceipt.title), findsNothing);
    expect(repo.requests, [_account]);

    _background(tester);
    repo.current = const [_privateReceipt];
    _resume(tester);
    await tester.pumpAndSettle();
    expect(find.text(_privateReceipt.title), findsOneWidget);
    expect(repo.requests, [_account, _account]);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();
    expect(repo.requests, [_account, _account]);
  });

  testWidgets(
    'a refresh on resume wins over a stale in-flight Inbox response',
    (tester) async {
      final oldResponse = Completer<List<FvSystemNotice>>();
      final repo = _Notices()..pending = oldResponse.future;
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpWidget(
        MaterialApp(
          home: FameverseInboxScreen(userId: _account, repository: repo),
        ),
      );
      expect(repo.requests, [_account]);

      _background(tester);
      repo.pending = null;
      repo.current = const [_privateReceipt];
      _resume(tester);
      await tester.pump();
      oldResponse.complete(const []);
      await tester.pumpAndSettle();

      expect(find.text(_privateReceipt.title), findsOneWidget);
      expect(repo.requests, [_account, _account]);
    },
  );
}
