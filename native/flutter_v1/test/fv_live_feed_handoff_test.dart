import 'package:flutter_test/flutter_test.dart';
import 'package:fameverse_live/features/shell/fv_live_feed_handoff.dart';

void main() {
  test('next viewer cannot mount during outgoing disposal frame', () {
    final handoff = FvLiveFeedHandoff()..initialize('a');
    expect(handoff.canMount('a'), isTrue);
    final generation = handoff.select('b')!;
    expect(handoff.canMount('a'), isFalse);
    expect(handoff.canMount('b'), isFalse);
    expect(handoff.complete(generation), isTrue);
    expect(handoff.canMount('b'), isTrue);
  });

  test('rapid swipes invalidate older frame callbacks', () {
    final handoff = FvLiveFeedHandoff()..initialize('a');
    final stale = handoff.select('b')!;
    final latest = handoff.select('c')!;
    expect(handoff.complete(stale), isFalse);
    expect(handoff.canMount('b'), isFalse);
    expect(handoff.canMount('c'), isFalse);
    expect(handoff.complete(latest), isTrue);
    expect(handoff.canMount('c'), isTrue);
  });

  test('removal cancels queued mount and reappearance waits a frame', () {
    final handoff = FvLiveFeedHandoff()..initialize('a');
    final stale = handoff.select('b')!;
    expect(handoff.select(null), isNull);
    expect(handoff.complete(stale), isFalse);
    final next = handoff.select('b')!;
    expect(handoff.canMount('b'), isFalse);
    expect(handoff.complete(next), isTrue);
  });

  test('unchanged selected room never remounts', () {
    final handoff = FvLiveFeedHandoff()..initialize('a');
    expect(handoff.select('a'), isNull);
    expect(handoff.canMount('a'), isTrue);
    final next = handoff.select('b')!;
    expect(handoff.select('b'), isNull);
    expect(handoff.complete(next), isTrue);
  });
}
