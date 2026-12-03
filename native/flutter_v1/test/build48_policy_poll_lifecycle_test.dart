import 'dart:async';

import 'package:fameverse_live/app/fameverse_app.dart';
import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/data/fv_policy_access.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _identity = FvIdentity(id: 'policy-member', email: 'member@example.test');
const _interval = Duration(minutes: 5);

class _Backend implements FameverseBackend {
  _Backend(this.currentIdentity);

  final events = StreamController<FvIdentity?>.broadcast(sync: true);

  @override
  FvIdentity? currentIdentity;

  @override
  Stream<FvIdentity?> get authChanges => events.stream;

  void update(FvIdentity? identity) {
    currentIdentity = identity;
    events.add(identity);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _LiveBackend implements FameverseLiveBackend {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _runApp(
  WidgetTester tester,
  _Backend backend,
  VoidCallback observeLookup,
) async {
  addTearDown(backend.events.close);
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  await tester.pumpWidget(
    FameverseApp(
      backend: backend,
      liveBackend: _LiveBackend(),
      policyLookup: () async {
        observeLookup();
        return const FvPolicyAccess(
          accountId: 'policy-member',
          policyVersion: '2026-10',
          decision: FvPolicyDecision.unsigned,
          verifiedForAccount: true,
        );
      },
    ),
  );
  await tester.pump();
}

void main() {
  testWidgets('policy polls only in foreground and rechecks on resume', (
    tester,
  ) async {
    var lookups = 0;
    await _runApp(tester, _Backend(_identity), () => lookups++);
    expect(lookups, 1);
    await tester.pump(_interval);
    expect(lookups, 2);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    await tester.pump(_interval * 2);
    expect(lookups, 2);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(lookups, 3);
    await tester.pump(_interval);
    expect(lookups, 4);
  });

  testWidgets('sign-out stops policy activity and sign-in restores it', (
    tester,
  ) async {
    var lookups = 0;
    final backend = _Backend(null);
    await _runApp(tester, backend, () => lookups++);
    await tester.pump(_interval * 2);
    expect(lookups, 0);

    backend.update(_identity);
    await tester.pump();
    expect(lookups, 1);
    await tester.pump(_interval);
    expect(lookups, 2);

    backend.update(null);
    await tester.pump();
    await tester.pump(_interval * 2);
    expect(lookups, 2);
  });
}
