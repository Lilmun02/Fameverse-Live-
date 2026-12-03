import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/features/shell/fv_live_feed_order.dart';

void main() {
  test('tap changes do not reorder the active swipe sequence', () {
    expect(fvRetainLiveFeedOrder(['a', 'b', 'c'], ['c', 'a', 'b']), [
      'a',
      'b',
      'c',
    ]);
  });

  test('ended rooms disappear and new ranked rooms append once', () {
    expect(
      fvRetainLiveFeedOrder(['a', 'b', 'c'], ['d', 'c', 'e', 'b', 'd']),
      ['b', 'c', 'd', 'e'],
    );
  });

  test('lane changes and empty feeds reset the sequence', () {
    expect(fvRetainLiveFeedOrder([], ['c', 'b']), ['c', 'b']);
    expect(fvRetainLiveFeedOrder(['a'], []), isEmpty);
  });
}
