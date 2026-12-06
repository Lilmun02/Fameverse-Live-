import 'package:fameverse_live/features/live/fv_live_tap_capture_gate.dart';
import 'package:flutter_test/flutter_test.dart';

import 'live_source.dart';

void main() {
  test('only successfully joined foreground viewers may capture taps', () {
    for (final joined in [false, true]) {
      for (final foreground in [false, true]) {
        for (final available in [false, true]) {
          expect(
            fvCanCaptureLiveTap(
              joined: joined,
              foreground: foreground,
              available: available,
            ),
            joined && foreground && available,
          );
        }
      }
    }
  });

  test('viewer guards capture before buffering and retains server ledger', () {
    final source = readViewerSource();
    final start = source.indexOf('void _tapStage() {');
    final end = source.indexOf('void _queueTapBuffer() {', start);
    expect(start, greaterThanOrEqualTo(0));
    expect(end, greaterThan(start));
    final capture = source.substring(start, end);
    expect(capture, contains('joined: _joinedOnce'));
    expect(capture, contains('foreground: _tapForeground'));
    expect(capture, contains('!_connectCancelled'));
    expect(capture, contains('_error == null'));
    expect(capture, contains('_activity != null'));
    expect(
      capture.indexOf('fvCanCaptureLiveTap('),
      lessThan(capture.indexOf('_tapBuffer.add(')),
    );
    expect(source, contains('widget.liveBackend.recordTapBatch('));
    expect(source, contains('_tapSync.acceptCommittedTotal('));
  });
}
