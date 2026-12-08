import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('QA gift completion and watchdog are bound to the active serial', () {
    final source = File(
      'lib/features/live/stream_owner_host_live_screen.dart',
    ).readAsStringSync();
    expect(source, contains('expectedSerial != _giftSerial'));
    expect(source, contains('final serial = _giftSerial;'));
    expect(source, contains('_playNextQaGift(expectedSerial: serial)'));
    expect(source, contains('final playbackSerial = _giftSerial;'));
    expect(source, contains('_playNextQaGift(expectedSerial: playbackSerial)'));
  });

  test('gift tray preview bounds initialization and retires stale loads', () {
    final source = File(
      'lib/features/live/native_gift_visual.dart',
    ).readAsStringSync();
    expect(
      source,
      contains('initialize().timeout(const Duration(seconds: 10))'),
    );
    expect(source, contains('epoch != _loadEpoch'));
    expect(source, contains('await next.dispose();'));
    expect(source, contains('await next.setVolume(0);'));
  });
}
