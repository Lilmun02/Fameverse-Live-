import 'dart:async';
import 'dart:io';

import 'package:fameverse_live/data/fv_daily_open_recorder.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('concurrent startup and profile requests share one daily open', () async {
    final completion = Completer<void>();
    var calls = 0;
    final recorder = FvDailyOpenRecorder(
      currentUserId: () => 'admin',
      submit: () {
        calls++;
        return completion.future;
      },
    );
    final first = recorder.record('admin');
    final second = recorder.record('admin');
    expect(calls, 1);
    completion.complete();
    await Future.wait([first, second]);
    expect(calls, 1);
  });

  test('another profile or a signed-out account is never credited', () async {
    String? identity = 'admin';
    var calls = 0;
    final recorder = FvDailyOpenRecorder(
      currentUserId: () => identity,
      submit: () async {
        calls++;
      },
    );
    await recorder.record('other');
    identity = null;
    await recorder.record('admin');
    expect(calls, 0);
  });

  test('a failed request retries on the next qualifying open', () async {
    var calls = 0;
    final recorder = FvDailyOpenRecorder(
      currentUserId: () => 'admin',
      submit: () async {
        calls++;
        if (calls == 1) throw StateError('offline');
      },
    );
    await recorder.record('admin');
    await recorder.record('admin');
    expect(calls, 2);
  });

  test('native shell records launch and resume using the server RPC', () {
    final shell = File(
      'lib/features/shell/fameverse_shell_build23.dart',
    ).readAsStringSync();
    final profile = File(
      'lib/features/profile/fv_profile_activity.dart',
    ).readAsStringSync();
    final recorder = File(
      'lib/data/fv_daily_open_recorder.dart',
    ).readAsStringSync();
    expect(
      'fvDailyOpenRecorder.record(widget.identity.id)'.allMatches(shell).length,
      2,
    );
    expect(profile, contains('await fvDailyOpenRecorder.record(userId)'));
    expect(recorder, contains("rpc('record_daily_open')"));
    expect(recorder, isNot(contains('DateTime.now()')));
  });
}
