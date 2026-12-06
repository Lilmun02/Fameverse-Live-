import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fameverse_live/features/live/viewer_media_join.dart';

void main() {
  test('Android joins a standard-audio room without requesting HiFi', () async {
    var joined = false;
    await joinViewerMedia(
      platform: TargetPlatform.android,
      join: () async => joined = true,
      hifiEnabled: () => false,
      configureVoice: (_) => fail('ordinary audio must be sufficient'),
    );
    expect(joined, isTrue);
  });

  test('Android reads the negotiated setting after the join', () async {
    var joined = false;
    var configured = false;
    await joinViewerMedia(
      platform: TargetPlatform.android,
      join: () async => joined = true,
      hifiEnabled: () => joined,
      configureVoice: (requiredForJoin) {
        expect(requiredForJoin, isFalse);
        configured = true;
      },
    );
    expect(configured, isTrue);
  });

  test('a failed Android join remains a failure', () async {
    await expectLater(
      joinViewerMedia(
        platform: TargetPlatform.android,
        join: () async => throw StateError('join failed'),
        hifiEnabled: () => fail('no negotiated settings'),
        configureVoice: (_) => fail('no connected session'),
      ),
      throwsStateError,
    );
  });

  test('iOS retains required voice configuration before joining', () async {
    var configured = false;
    await joinViewerMedia(
      platform: TargetPlatform.iOS,
      configureVoice: (requiredForJoin) => configured = requiredForJoin,
      join: () async => expect(configured, isTrue),
      hifiEnabled: () => fail('iOS does not defer configuration'),
    );
  });
}
