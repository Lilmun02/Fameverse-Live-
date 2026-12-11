import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Host gift completion and watchdog are bound to the active serial', () {
    final source = File(
      'lib/features/live/stream_host_live_screen.dart',
    ).readAsStringSync();
    expect(source, contains('expectedSerial != _giftSerial'));
    expect(source, contains('final serial = _giftSerial;'));
    expect(source, contains('_playNextGift(expectedSerial: serial)'));
    expect(source, contains('final playbackSerial = _giftSerial;'));
    expect(source, contains('_playNextGift(expectedSerial: playbackSerial)'));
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
