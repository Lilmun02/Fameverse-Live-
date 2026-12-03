import 'dart:convert';

import 'package:fameverse_live/data/fv_policy_access.dart';
import 'package:fameverse_live/data/fv_system_alert_preferences_repository.dart';
import 'package:fameverse_live/data/fv_system_inbox_repository.dart';
import 'package:fameverse_live/features/profile/fameverse_inbox_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

const _account = 'member-a';
const _other = 'member-b';

Future<void> _session(String accountId) {
  final expires = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600;
  final payload = base64Url
      .encode(utf8.encode(jsonEncode({'exp': expires, 'sub': accountId})))
      .replaceAll('=', '');
  return Supabase.instance.client.auth.setInitialSession(
    jsonEncode({
      'access_token': 'e30.$payload.fixture',
      'refresh_token': 'fixture',
      'token_type': 'bearer',
      'user': {'id': accountId},
    }),
  );
}

class _PrivateNotices implements FvSystemInboxRepository {
  @override
  Future<List<FvSystemNotice>> loadForUser(String userId) async => const [
    FvSystemNotice(
      id: 'private-notice',
      title: 'Private milestone',
      summary: 'Only for this account.',
    ),
  ];
}

class _AlertPreference implements FvSystemAlertPreferencesRepository {
  bool value = false;
  final writes = <({String accountId, bool optedIn})>[];

  @override
  Future<bool> load(String accountId) async => value;

  @override
  Future<bool> setOptedIn(String accountId, bool optedIn) async {
    writes.add((accountId: accountId, optedIn: optedIn));
    return value = optedIn;
  }
}

const _unsigned = FvPolicyAccess(
  accountId: _account,
  policyVersion: 'fixture-policy',
  decision: FvPolicyDecision.unsigned,
  verifiedForAccount: true,
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    SharedPreferences.setMockInitialValues({});
    await Supabase.initialize(
      url: 'https://fixture.invalid',
      publishableKey: 'fixture-key',
      authOptions: const FlutterAuthClientOptions(
        autoRefreshToken: false,
        detectSessionInUri: false,
        localStorage: EmptyLocalStorage(),
      ),
    );
  });
  setUp(() => _session(_account));
  tearDownAll(() => Supabase.instance.dispose());

  testWidgets(
    'Inbox signup and opt-out leave mandatory notices and private Inbox alone',
    (tester) async {
      final alerts = _AlertPreference();
      await tester.pumpWidget(
        MaterialApp(
          home: FameverseInboxScreen(
            userId: _account,
            policyAccess: _unsigned,
            repository: _PrivateNotices(),
            auth: Supabase.instance.client.auth,
            alertPreferencesRepository: alerts,
          ),
        ),
      );

      Future<void> expectInbox() async {
        await tester.pumpAndSettle();
        expect(find.text('Policy response needed'), findsOneWidget);
        expect(find.text('Private milestone'), findsOneWidget);
      }

      Future<void> openPreferences() async {
        final manage = find.text('Manage system alerts');
        expect(manage, findsOneWidget);
        await tester.ensureVisible(manage);
        await tester.tap(manage);
        await tester.pumpAndSettle();
        expect(
          find.byKey(const Key('build48-notification-settings-screen')),
          findsOneWidget,
        );
        expect(
          find.textContaining('Device notifications are not available'),
          findsOneWidget,
        );
      }

      await expectInbox();
      await openPreferences();
      expect(alerts.writes, isEmpty);
      expect(find.text('Not signed up'), findsOneWidget);
      await tester.tap(find.text('Sign up for system alerts'));
      await tester.pumpAndSettle();
      expect(find.text('Signed up'), findsOneWidget);
      await tester.pageBack();
      await expectInbox();

      await openPreferences();
      expect(find.text('Signed up'), findsOneWidget);
      await tester.tap(find.text('Opt out of system alerts'));
      await tester.pumpAndSettle();
      expect(find.text('Not signed up'), findsOneWidget);
      expect(alerts.writes, [
        (accountId: _account, optedIn: true),
        (accountId: _account, optedIn: false),
      ]);
      await tester.pageBack();
      await expectInbox();
    },
  );

  testWidgets('a session switch hides private notices and alert settings', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: FameverseInboxScreen(
          userId: _account,
          policyAccess: _unsigned,
          repository: _PrivateNotices(),
          auth: Supabase.instance.client.auth,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Private milestone'), findsOneWidget);
    expect(find.text('Policy response needed'), findsOneWidget);

    await _session(_other);
    await tester.pumpAndSettle();
    expect(find.text('Private milestone'), findsNothing);
    expect(find.text('Policy response needed'), findsNothing);
    expect(find.text('Manage system alerts'), findsNothing);
    expect(find.textContaining('session is unavailable'), findsOneWidget);
  });
}
