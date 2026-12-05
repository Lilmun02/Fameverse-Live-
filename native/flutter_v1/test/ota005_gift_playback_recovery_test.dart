import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:video_player/video_player.dart';
import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/features/live/native_live_components.dart';

void main() {
  test('buffering and partially played videos never complete the gift', () {
    const duration = Duration(seconds: 12);
    const buffering = VideoPlayerValue(
      duration: duration,
      position: Duration(seconds: 2),
      isInitialized: true,
      isBuffering: true,
    );
    expect(fvGiftVideoFinished(buffering), isFalse);
    expect(
      fvGiftVideoFinished(buffering.copyWith(isBuffering: false)),
      isFalse,
    );
    expect(
      fvGiftVideoFinished(
        buffering.copyWith(
          position: duration,
          isBuffering: false,
          isCompleted: true,
        ),
      ),
      isTrue,
    );
  });

  testWidgets('missing cinematic media has a readable bounded failure', (
    tester,
  ) async {
    var finished = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NativeGiftOverlay(
            playback: const FvGiftPlayback(
              gift: FvGiftDefinition(
                id: 'missing',
                label: 'Missing',
                cost: 1000,
                category: 'fameverse',
                cinematic: true,
              ),
              quantity: 1,
              sender: 'Tester',
            ),
            onFinished: () => finished++,
          ),
        ),
      ),
    );
    final message = tester.widget<Text>(
      find.text('Premium gift media could not load'),
    );
    expect(message.style?.decoration, TextDecoration.none);
    expect(message.style?.color, Colors.white);
    await tester.pump(const Duration(seconds: 4));
    expect(finished, 1);
    await tester.pump(const Duration(seconds: 10));
    expect(finished, 1);
  });
}
