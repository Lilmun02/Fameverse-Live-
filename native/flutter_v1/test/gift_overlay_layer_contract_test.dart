import 'package:flutter_test/flutter_test.dart';

import 'live_source.dart';

void main() {
  test('viewer gift overlay stays above transient tap effects', () {
    final source = readViewerSource();

    final tapBursts = source.indexOf('..._tapBursts.map(');
    final giftOverlay = source.indexOf("ValueKey('viewer-gift-\$_giftSerial')");

    expect(tapBursts, greaterThanOrEqualTo(0));
    expect(giftOverlay, greaterThanOrEqualTo(0));
    expect(
      giftOverlay,
      greaterThan(tapBursts),
      reason:
          'Gift playback must paint after tap particles so it cannot be visually covered.',
    );
  });
}
