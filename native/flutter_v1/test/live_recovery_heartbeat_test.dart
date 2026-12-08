import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final now = DateTime.utc(2026, 12, 8, 19);

  test('a live room with fresh heartbeat can be recovered directly', () {
    expect(
      fvLiveRecoveryAvailability(
        status: 'live',
        heartbeat: now.subtract(const Duration(seconds: 20)),
        now: now,
      ),
      FvLiveRecoveryAvailability.active,
    );
  });

  test('a stale heartbeat is not evidence that a live ended', () {
    for (final heartbeat in [
      now.subtract(const Duration(seconds: 46)),
      null,
    ]) {
      expect(
        fvLiveRecoveryAvailability(
          status: 'live',
          heartbeat: heartbeat,
          now: now,
        ),
        FvLiveRecoveryAvailability.stale,
      );
    }
  });

  test('ended or inaccessible rooms cannot be rejoined', () {
    for (final status in ['ended', null]) {
      expect(
        fvLiveRecoveryAvailability(status: status, heartbeat: now, now: now),
        FvLiveRecoveryAvailability.unavailable,
      );
    }
  });
}
