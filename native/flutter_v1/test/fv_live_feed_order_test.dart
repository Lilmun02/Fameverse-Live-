import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/features/shell/fv_live_feed_order.dart';

void main() {
  test('tap changes do not reorder the active swipe sequence', () {
    final result = fvRetainLiveFeedOrder(['a', 'b', 'c'], ['c', 'a', 'b']);
    expect(result, ['a', 'b', 'c']);
  });

  test('ended rooms disappear and new rooms append once', () {
    final before = ['a', 'b', 'c'];
    final ranked = ['d', 'c', 'e', 'b', 'd'];
    expect(fvRetainLiveFeedOrder(before, ranked), ['b', 'c', 'd', 'e']);
  });

  test('lane changes and empty feeds reset the sequence', () {
    expect(fvRetainLiveFeedOrder([], ['c', 'b']), ['c', 'b']);
    expect(fvRetainLiveFeedOrder(['a'], []), isEmpty);
  });
}
