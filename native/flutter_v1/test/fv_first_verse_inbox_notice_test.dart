import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/data/fv_system_inbox_repository.dart';

void main() {
  Map<String, dynamic> earned() => {
    'enrolled': true,
    'member_status': 'earned',
    'badge_unlocked': true,
    'completed_required': 8,
    'required_total': 8,
    'badge_unlocked_at': '2026-12-02T20:00:00Z',
  };

  test('First Verse completion produces one stable server-dated notice', () {
    final first = fvFirstVerseCompletionNotice([earned()]);
    final second = fvFirstVerseCompletionNotice([earned()]);
    expect(first?.id, 'first-verse-earned');
    expect(first?.id, second?.id);
    expect(first?.title, 'First Verse unlocked');
    expect(first?.publishedAt, DateTime.utc(2026, 12, 2, 20));
  });

  test('missing, blocked, incomplete or malformed status yields no notice', () {
    final invalid = [
      null,
      [],
      [earned(), earned()],
      ['invalid'],
      [earned()..['enrolled'] = false],
      [earned()..['member_status'] = 'revoked'],
      [earned()..['badge_unlocked'] = false],
      [earned()..['completed_required'] = 7],
      [earned()..['required_total'] = 0],
      [earned()..['badge_unlocked_at'] = null],
      [earned()..['badge_unlocked_at'] = 'invalid'],
    ];
    for (final response in invalid) {
      expect(fvFirstVerseCompletionNotice(response), isNull);
    }
  });
}
