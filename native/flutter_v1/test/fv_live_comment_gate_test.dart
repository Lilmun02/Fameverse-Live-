import 'package:fameverse_live/features/live/fv_live_comment_gate.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('does not send until realtime subscription is ready', () {
    final gate = FvLiveCommentGate();
    expect(gate.beginSend(), isFalse);
    gate.updateReady(true);
    expect(gate.beginSend(), isTrue);
    expect(gate.beginSend(), isFalse);
    gate.finishSend();
    expect(gate.beginSend(), isTrue);
  });

  test('disconnect blocks new sends until resubscription', () {
    final gate = FvLiveCommentGate()..updateReady(true);
    expect(gate.beginSend(), isTrue);
    gate.updateReady(false);
    gate.finishSend();
    expect(gate.beginSend(), isFalse);
    gate.updateReady(true);
    expect(gate.beginSend(), isTrue);
  });

  test('duplicate local or remote comment IDs render once', () {
    final gate = FvLiveCommentGate();
    expect(gate.accept('comment-a'), isTrue);
    expect(gate.accept('comment-a'), isFalse);
    expect(gate.accept('comment-b'), isTrue);
    expect(gate.accept(null), isTrue);
  });

  test('deduplication history has a bounded size', () {
    final gate = FvLiveCommentGate(maxSeen: 2);
    expect(gate.accept('a'), isTrue);
    expect(gate.accept('b'), isTrue);
    expect(gate.accept('c'), isTrue);
    expect(gate.accept('b'), isFalse);
    expect(gate.accept('a'), isTrue);
  });

  test('closed room ignores late status and messages', () {
    final gate = FvLiveCommentGate()..updateReady(true);
    gate.close();
    gate.updateReady(true);
    expect(gate.beginSend(), isFalse);
    expect(gate.accept('late-comment'), isFalse);
  });
}
