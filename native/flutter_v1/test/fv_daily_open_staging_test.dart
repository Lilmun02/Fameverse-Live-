import 'dart:async';
import 'dart:io';

import 'package:fameverse_live/app/fv_daily_open_staging.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const production = 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co';
  const staging = 'https://bbbbbbbbbbbbbbbbbbbb.supabase.co';
  const publishable = 'sb_publishable_test-only';
  FvDailyOpenQaConfig? config({
    bool enabled = true,
    String url = staging,
    String key = publishable,
  }) => FvDailyOpenQaConfig.parse(
    enabled: enabled,
    url: url,
    publishableKey: key,
    productionUrl: production,
  );

  test('disabled and unsafe targets never produce a daily-open endpoint', () {
    expect(config(enabled: false), isNull);
    expect(config(url: production), isNull);
    expect(config(url: '$production/'), isNull);
    expect(config(url: 'http://bbbbbbbbbbbbbbbbbbbb.supabase.co'), isNull);
    expect(config(url: '$staging.invalid'), isNull);
    expect(config(url: '$staging/rest/v1'), isNull);
    expect(config(key: 'sb_secret_never'), isNull);
    expect(
      config()?.endpoint.toString(),
      '$staging/rest/v1/rpc/record_daily_open',
    );
  });

  test('normal startup does not install the staging app-open observer', () {
    final mainFile = File('lib/main.dart').readAsStringSync();
    expect(
      mainFile,
      contains("bool.fromEnvironment('FAMEVERSE_FIRST_VERSE_QA')"),
    );
    expect(
      mainFile.indexOf('if (firstVerseQa && staging == null)'),
      lessThan(mainFile.indexOf('Supabase.initialize')),
    );
    expect(
      mainFile.indexOf('if (staging == null)'),
      lessThan(mainFile.indexOf('FvDailyOpenObserver(')),
    );
    final writer = File(
      'lib/app/fv_daily_open_staging.dart',
    ).readAsStringSync();
    expect(writer, contains("request.write('{}')"));
    expect(writer, contains('request.followRedirects = false'));
  });

  testWidgets('counts cold launch but skips signed-out resumes', (
    tester,
  ) async {
    final events = StreamController<FvDailyOpenAuthSignal>.broadcast(
      sync: true,
    );
    addTearDown(events.close);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    final requests = <String>[];
    await tester.pumpWidget(
      FvDailyOpenObserver(
        initialAccount: 'alice',
        authChanges: events.stream,
        record: (id) async => requests.add(id),
        child: const SizedBox(),
      ),
    );
    await tester.pump();
    expect(requests, ['alice']);
    events.add(const FvDailyOpenAuthSignal('alice'));
    await tester.pump();
    expect(requests, ['alice']);
    events.add(const FvDailyOpenAuthSignal(null));
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(requests, ['alice']);
  });

  testWidgets('re-auth and resume retry without rebinding in-flight actors', (
    tester,
  ) async {
    final events = StreamController<FvDailyOpenAuthSignal>.broadcast(
      sync: true,
    );
    addTearDown(events.close);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    final requests = <String>[];
    final aliceRequest = Completer<void>();
    await tester.pumpWidget(
      FvDailyOpenObserver(
        initialAccount: 'alice',
        authChanges: events.stream,
        record: (id) {
          requests.add(id);
          if (id == 'alice') return aliceRequest.future;
          if (requests.length == 2) {
            return Future<void>.error(StateError('isolated network failed'));
          }
          return Future<void>.value();
        },
        child: const SizedBox(),
      ),
    );
    expect(requests, isEmpty);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(requests, ['alice']);
    events.add(const FvDailyOpenAuthSignal('queued-but-signed-out'));
    events.add(const FvDailyOpenAuthSignal(null));
    events.add(const FvDailyOpenAuthSignal('bob'));
    await tester.pump();
    expect(requests, ['alice', 'bob']);
    aliceRequest.complete();
    events.add(const FvDailyOpenAuthSignal('bob', reauthenticated: true));
    await tester.pump();
    expect(requests, ['alice', 'bob', 'bob']);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(requests, ['alice', 'bob', 'bob', 'bob']);
    expect(tester.takeException(), isNull);
  });
}
