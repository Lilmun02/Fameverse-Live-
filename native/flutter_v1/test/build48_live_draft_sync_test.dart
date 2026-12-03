import 'dart:async';

import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/data/fv_live_draft_saved.dart';
import 'package:fameverse_live/features/live/native_camera_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

const _account = FvIdentity(id: 'live-creator', email: 'fixture@example.test');
const _titleKey = Key('native-live-title');
const _goalKey = Key('native-live-goal');
const _cameraChannel = MethodChannel('plugins.flutter.io/camera');
const _original = FvLiveDraft(
  title: 'Original live',
  goal: 'Original goal',
  wishlistGiftIds: [],
);

class _DraftBackend implements FameverseLiveBackend {
  _DraftBackend(this.pending);

  final Future<FvLiveDraft> pending;

  @override
  Future<FvLiveDraft> loadLiveDraft(String userId) => pending;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _mountLive(
  WidgetTester tester, {
  Future<FvLiveDraft>? pending,
}) async {
  tester.view.physicalSize = const Size(800, 1000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      home: NativeCameraScreen(
        liveBackend: _DraftBackend(pending ?? Future.value(_original)),
        identity: _account,
        profile: const FvProfile(
          id: 'live-creator',
          displayName: 'Creator',
          username: 'creator',
          bio: '',
          avatarUrl: null,
          createdAt: null,
        ),
        onLiveEnded: () async {},
      ),
    ),
  );
  if (pending == null) await tester.pumpAndSettle();
}

String _value(WidgetTester tester, Key key) =>
    tester.widget<TextField>(find.byKey(key)).controller!.text;

void _notify({String accountId = 'live-creator'}) {
  notifyFvLiveDraftSaved((
    accountId: accountId,
    title: 'Saved from Settings',
    goal: 'Saved goal',
  ));
}

void main() {
  testWidgets('a saved draft cannot cross to a different account setup', (
    tester,
  ) async {
    await _mountLive(tester);
    _notify(accountId: 'different-account');
    await tester.pump();
    expect(_value(tester, _titleKey), _original.title);
    expect(_value(tester, _goalKey), _original.goal);
  });

  for (final key in [_titleKey, _goalKey]) {
    testWidgets('an unsaved local edit protects both fields: $key', (
      tester,
    ) async {
      await _mountLive(tester);
      await tester.enterText(find.byKey(key), 'Unsaved edit');
      await tester.pump();
      _notify();
      await tester.pump();
      expect(_value(tester, key), 'Unsaved edit');
      final untouched = key == _titleKey ? _goalKey : _titleKey;
      expect(
        _value(tester, untouched),
        key == _titleKey ? _original.goal : _original.title,
      );
    });
  }

  testWidgets('a pending first load cannot replace a newer Settings save', (
    tester,
  ) async {
    final load = Completer<FvLiveDraft>();
    await _mountLive(tester, pending: load.future);

    _notify();
    await tester.pumpAndSettle();
    expect(_value(tester, _titleKey), 'Saved from Settings');
    expect(find.text('Camera preview is off'), findsOneWidget);

    load.complete(_original);
    await tester.pumpAndSettle();
    expect(_value(tester, _titleKey), 'Saved from Settings');
    expect(_value(tester, _goalKey), 'Saved goal');
  });

  testWidgets('an explicit pending preview cannot be modified by a save', (
    tester,
  ) async {
    final pending = Completer<Object?>();
    final cameraCalls = <String>[];
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(_cameraChannel, (call) {
      cameraCalls.add(call.method);
      return pending.future;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(_cameraChannel, null));
    await _mountLive(tester);

    expect(cameraCalls, isEmpty);
    await tester.tap(find.byKey(const Key('native-enable-camera-preview')));
    await tester.pump();
    expect(cameraCalls, ['availableCameras']);
    _notify();
    await tester.pump();

    expect(_value(tester, _titleKey), _original.title);
    expect(cameraCalls, ['availableCameras']);
    pending.complete(<Map<String, dynamic>>[]);
    await tester.pumpAndSettle();
    expect(_value(tester, _titleKey), _original.title);
    expect(find.text('Camera preview is off'), findsOneWidget);
  });

  testWidgets('a Go Live confirmation in progress freezes the current draft', (
    tester,
  ) async {
    await _mountLive(tester);
    final go = find.byKey(const Key('native-go-live'));
    await tester.ensureVisible(go);
    await tester.tap(go);
    await tester.pumpAndSettle();
    expect(find.text('Go live now?'), findsOneWidget);

    _notify();
    await tester.pump();
    await tester.tap(find.byKey(const Key('cancel-go-live-confirmation')));
    await tester.pumpAndSettle();

    expect(_value(tester, _titleKey), _original.title);
    expect(_value(tester, _goalKey), _original.goal);
  });
}
