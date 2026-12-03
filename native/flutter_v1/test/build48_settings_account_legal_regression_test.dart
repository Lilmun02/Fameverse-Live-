import 'dart:convert';

import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/data/fameverse_beta_backend.dart';
import 'package:fameverse_live/features/profile/fameverse_policy_screen.dart';
import 'package:fameverse_live/features/profile/native_profile_build23.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

const _account = FvIdentity(id: 'test-account', email: 'private@example.test');
const _otherAccount = FvIdentity(
  id: 'other-account',
  email: 'other@example.test',
);

Future<void> _setTestSession(FvIdentity identity) {
  final expires = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600;
  final tokenPayload = base64Url
      .encode(utf8.encode(jsonEncode({'exp': expires, 'sub': identity.id})))
      .replaceAll('=', '');
  return Supabase.instance.client.auth.setInitialSession(
    jsonEncode({
      'access_token': 'e30.$tokenPayload.fixture',
      'refresh_token': 'fixture',
      'token_type': 'bearer',
      'user': {'id': identity.id, 'email': identity.email},
    }),
  );
}

Future<void> _openSettings(
  WidgetTester tester, {
  required Future<void> Function() signOut,
}) async {
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: Builder(
          builder: (context) => NativeProfileBuild23Screen(
            profile: const FvProfile(
              id: 'test-account',
              displayName: 'Test Member',
              username: 'testmember',
              bio: '',
              avatarUrl: null,
              createdAt: null,
            ),
            identity: _account,
            network: const FvFollowNetwork(
              followers: [],
              following: [],
              followerIds: {},
              followingIds: {},
            ),
            isOwner: false,
            betaStatus: FvBetaProgramStatus.notEnrolled,
            avatarBusy: false,
            onChangePhoto: () {},
            onEdit: () {},
            onCreatorStudio: () {},
            onFirstVerse: null,
            onSignOut: signOut,
            onPolicies: () => Navigator.of(context).push<void>(
              MaterialPageRoute(builder: (_) => const FameversePolicyScreen()),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.byKey(const Key('profile-settings-button')));
  await tester.pumpAndSettle();
  expect(find.byKey(const Key('build23-settings-screen')), findsOneWidget);
}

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
  setUp(() => _setTestSession(_account));
  tearDownAll(() => Supabase.instance.dispose());

  testWidgets('settings sign-out does not affect a different session', (
    tester,
  ) async {
    var signOuts = 0;
    await _openSettings(tester, signOut: () async => signOuts++);
    await tester.enterText(
      find.byKey(const Key('settings-search-field')),
      'sign out',
    );
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(find.text('Sign out?'), findsOneWidget);

    await _setTestSession(_otherAccount);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Sign out'));
    await tester.pumpAndSettle();

    expect(signOuts, 0);
    expect(find.byKey(const Key('build23-settings-screen')), findsOneWidget);
  });

  testWidgets('settings reports a failed sign-out and supports retry', (
    tester,
  ) async {
    var signOuts = 0;
    await _openSettings(
      tester,
      signOut: () async {
        signOuts++;
        if (signOuts == 1) throw StateError('offline');
      },
    );
    await tester.tap(find.text('Account & security'));
    await tester.pumpAndSettle();
    final action = find.widgetWithText(ListTile, 'Sign out');
    final confirm = find.widgetWithText(FilledButton, 'Sign out');

    await tester.tap(action);
    await tester.pumpAndSettle();
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Could not sign out. Try again.'), findsOneWidget);
    expect(find.text(_account.email), findsOneWidget);

    await tester.tap(action);
    await tester.pumpAndSettle();
    await tester.tap(confirm);
    await tester.pumpAndSettle();
    expect(signOuts, 2);
    expect(find.byKey(const Key('build23-profile-screen')), findsOneWidget);
  });

  for (final (row, document) in [
    ('Terms of Use', 'Fameverse Beta Terms of Use'),
    ('Privacy Notice', 'Fameverse Beta Privacy Notice'),
    ('Community Standards', 'Fameverse Community Standards'),
    ('Creator Beta Terms', 'Fameverse Creator Beta Terms'),
  ]) {
    testWidgets('Safety & Legal opens $row', (tester) async {
      await tester.pumpWidget(const MaterialApp(home: FameversePolicyScreen()));
      final tile = find.text(row);
      await tester.ensureVisible(tile);
      await tester.tap(tile);
      await tester.pumpAndSettle();
      expect(find.textContaining(document), findsOneWidget);
    });
  }
}
