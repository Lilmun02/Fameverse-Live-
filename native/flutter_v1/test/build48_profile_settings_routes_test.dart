import 'dart:async';
import 'dart:convert';

import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/data/fameverse_beta_backend.dart';
import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/data/fv_live_preferences_repository.dart';
import 'package:fameverse_live/data/fv_system_alert_preferences_repository.dart';
import 'package:fameverse_live/features/live/native_camera_screen.dart';
import 'package:fameverse_live/features/profile/fameverse_policy_screen.dart';
import 'package:fameverse_live/features/profile/live_preferences_screen.dart';
import 'package:fameverse_live/features/profile/native_profile_build23.dart';
import 'package:fameverse_live/features/profile/notification_settings_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

const _account = FvIdentity(id: 'test-account', email: 'private@example.test');
const _otherAccount = FvIdentity(
  id: 'other-account',
  email: 'other@example.test',
);
const _accountPage = Key('build48-account-security-screen');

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

class _DraftRepository implements FvLivePreferencesRepository {
  FvLivePreferenceDraft value = const FvLivePreferenceDraft(
    title: 'Initial title',
    goal: 'Initial goal',
  );
  final List<String> savedAccounts = [];
  bool failSave = false;

  @override
  Future<FvLivePreferenceDraft> load(String accountId) async => value;

  @override
  Future<FvLivePreferenceDraft> save(
    String accountId,
    FvLivePreferenceDraft draft,
  ) async {
    savedAccounts.add(accountId);
    if (failSave) throw StateError('offline');
    return value = draft;
  }
}

class _AlertRepository implements FvSystemAlertPreferencesRepository {
  bool value = false;
  bool fail = false;
  Completer<bool>? pendingChange;
  final writes = <({String id, bool optedIn})>[];

  @override
  Future<bool> load(String accountId) async => value;

  @override
  Future<bool> setOptedIn(String accountId, bool optedIn) async {
    writes.add((id: accountId, optedIn: optedIn));
    if (fail) throw StateError('offline');
    final pending = pendingChange;
    if (pending != null) return pending.future;
    return value = optedIn;
  }
}

class _MountedLiveBackend implements FameverseLiveBackend {
  @override
  Future<FvLiveDraft> loadLiveDraft(String userId) async => const FvLiveDraft(
    title: 'Fallback title',
    goal: 'Fallback goal',
    wishlistGiftIds: [],
  );

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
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

  testWidgets(
    'Account & Security displays private session email and requires sign-out confirmation',
    (tester) async {
      var signOuts = 0;
      await _openSettings(tester, signOut: () async => signOuts++);
      expect(find.text(_account.email), findsNothing);

      await tester.tap(find.text('Account & security'));
      await tester.pumpAndSettle();

      expect(find.byKey(_accountPage), findsOneWidget);
      expect(find.text(_account.email), findsOneWidget);

      await tester.tap(find.widgetWithText(ListTile, 'Sign out'));
      await tester.pumpAndSettle();
      expect(find.text('Sign out?'), findsOneWidget);
      expect(signOuts, 0);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(signOuts, 0);

      await tester.tap(find.widgetWithText(ListTile, 'Sign out'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Sign out'));
      await tester.pumpAndSettle();
      expect(signOuts, 1);
      expect(find.byKey(const Key('build23-profile-screen')), findsOneWidget);
    },
  );

  testWidgets(
    'a changed session hides the old account and blocks stale sign-out',
    (tester) async {
      var signOuts = 0;
      await _openSettings(tester, signOut: () async => signOuts++);
      await tester.tap(find.text('Account & security'));
      await tester.pumpAndSettle();
      expect(find.text(_account.email), findsOneWidget);

      await tester.tap(find.widgetWithText(ListTile, 'Sign out'));
      await tester.pumpAndSettle();
      await _setTestSession(_otherAccount);
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Sign out'));
      await tester.pumpAndSettle();

      expect(signOuts, 0);
      expect(find.text(_account.email), findsNothing);
      expect(find.text(_otherAccount.email), findsNothing);
      expect(find.widgetWithText(ListTile, 'Sign out'), findsNothing);
    },
  );

  testWidgets(
    'Safety & Legal opens the shared policy screen and Terms of Use',
    (tester) async {
      await _openSettings(tester, signOut: () async {});
      await tester.enterText(
        find.byKey(const Key('settings-search-field')),
        'safety and legal',
      );
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Safety & legal'));
      await tester.pumpAndSettle();
      expect(find.byType(FameversePolicyScreen), findsOneWidget);

      await tester.tap(find.text('Terms of Use'));
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Fameverse Beta Terms of Use'),
        findsOneWidget,
      );
    },
  );

  testWidgets('Live Preferences opens an account-bound live draft editor', (
    tester,
  ) async {
    await _openSettings(tester, signOut: () async {});
    await tester.enterText(
      find.byKey(const Key('settings-search-field')),
      'live preferences',
    );
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Live preferences'));
    await tester.pumpAndSettle();

    expect(
      find.byKey(const Key('build48-live-preferences-screen')),
      findsOneWidget,
    );
    expect(find.text('Preview camera'), findsNothing);
    expect(find.text('Go Live'), findsNothing);
  });

  testWidgets(
    'Live Preferences saves only confirmed draft changes for its account',
    (tester) async {
      final draft = _DraftRepository()..failSave = true;
      await tester.pumpWidget(
        MaterialApp(
          home: LivePreferencesScreen(
            auth: Supabase.instance.client.auth,
            accountId: _account.id,
            repository: draft,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Initial title'), findsOneWidget);
      expect(find.text('Initial goal'), findsOneWidget);
      final title = find.byKey(const Key('live-preferences-title'));
      final goal = find.byKey(const Key('live-preferences-goal'));
      final save = find.widgetWithText(FilledButton, 'Save live draft');
      await tester.enterText(title, 'Tonight');
      await tester.enterText(goal, '10 taps');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(
        find.text('Could not save your live draft. Try again.'),
        findsOneWidget,
      );
      expect(draft.value.title, 'Initial title');
      expect(find.text('Tonight'), findsOneWidget);

      draft.failSave = false;
      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(draft.savedAccounts, [_account.id, _account.id]);
      expect(draft.value.title, 'Tonight');
      expect(draft.value.goal, '10 taps');
      expect(find.text('Live draft saved.'), findsOneWidget);
      await _setTestSession(_otherAccount);
      await tester.pumpAndSettle();
      expect(find.text('Tonight'), findsNothing);
      expect(save, findsNothing);
    },
  );

  testWidgets(
    'Notifications opens the account preference without promising push',
    (tester) async {
      await _openSettings(tester, signOut: () async {});
      await tester.enterText(
        find.byKey(const Key('settings-search-field')),
        'notifications',
      );
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Notifications'));
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('build48-notification-settings-screen')),
        findsOneWidget,
      );
      expect(
        find.textContaining('Device notifications are not available'),
        findsOneWidget,
      );
      expect(find.textContaining('Mandatory policy notices'), findsOneWidget);
    },
  );

  testWidgets(
    'optional alert preference defaults off and changes only after save',
    (tester) async {
      final repository = _AlertRepository()..fail = true;
      await tester.pumpWidget(
        MaterialApp(
          home: NotificationSettingsScreen(
            accountId: _account.id,
            repository: repository,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(repository.writes, isEmpty);
      expect(find.text('Not signed up'), findsOneWidget);
      final optIn = find.text('Sign up for system alerts');
      await tester.tap(optIn);
      await tester.pumpAndSettle();
      expect(find.text('Not signed up'), findsOneWidget);
      expect(find.textContaining('Could not save'), findsOneWidget);
      expect(find.text('Signed up'), findsNothing);

      repository.fail = false;
      await tester.tap(optIn);
      await tester.pumpAndSettle();
      expect(find.text('Signed up'), findsOneWidget);
      await tester.tap(find.text('Opt out of system alerts'));
      await tester.pumpAndSettle();
      expect(find.text('Not signed up'), findsOneWidget);
      expect(repository.writes, [
        (id: _account.id, optedIn: true),
        (id: _account.id, optedIn: true),
        (id: _account.id, optedIn: false),
      ]);
      expect(find.textContaining('Mandatory policy notices'), findsOneWidget);
    },
  );

  testWidgets(
    'notification preference does not present a stale-session result',
    (tester) async {
      final pending = Completer<bool>();
      final repository = _AlertRepository()..pendingChange = pending;
      await tester.pumpWidget(
        MaterialApp(
          home: NotificationSettingsScreen(
            accountId: _account.id,
            repository: repository,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign up for system alerts'));
      await tester.pump();
      await _setTestSession(_otherAccount);
      pending.complete(true);
      await tester.pumpAndSettle();

      expect(find.text('Signed up'), findsNothing);
      expect(find.text('Opt out of system alerts'), findsNothing);
      expect(find.textContaining('session is unavailable'), findsOneWidget);
    },
  );

  testWidgets(
    'confirmed settings save updates mounted clean Live without restart',
    (tester) async {
      tester.view.physicalSize = const Size(800, 1000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final nav = GlobalKey<NavigatorState>();
      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: nav,
          home: NativeCameraScreen(
            liveBackend: _MountedLiveBackend(),
            identity: _account,
            profile: const FvProfile(
              id: 'test-account',
              displayName: 'Test Member',
              username: 'testmember',
              bio: '',
              avatarUrl: null,
              createdAt: null,
            ),
            onLiveEnded: () async {},
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Fallback title'), findsOneWidget);
      expect(find.text('Camera preview is off'), findsOneWidget);

      nav.currentState!.push<void>(
        MaterialPageRoute(
          builder: (_) => LivePreferencesScreen(
            auth: Supabase.instance.client.auth,
            accountId: _account.id,
            repository: _DraftRepository(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('live-preferences-title')),
        'Tonight',
      );
      await tester.enterText(
        find.byKey(const Key('live-preferences-goal')),
        '10 taps',
      );
      await tester.testTextInput.receiveAction(TextInputAction.done);
      final save = find.widgetWithText(FilledButton, 'Save live draft');
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();
      nav.currentState!.pop();
      await tester.pumpAndSettle();

      expect(find.text('Tonight'), findsOneWidget);
      expect(find.text('10 taps'), findsOneWidget);
      expect(find.text('Camera preview is off'), findsOneWidget);
    },
  );
}
