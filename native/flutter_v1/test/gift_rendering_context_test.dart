import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/features/live/native_live_components.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('gift presentation ignores inherited underline and hit tests', (
    tester,
  ) async {
    var taps = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: DefaultTextStyle(
          style: const TextStyle(
            color: Colors.red,
            decoration: TextDecoration.underline,
          ),
          child: Stack(
            fit: StackFit.expand,
            children: [
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => taps++,
                child: const SizedBox.expand(),
              ),
              const NativeGiftOverlay(
                playback: FvGiftPlayback(
                  gift: FvGiftDefinition(
                    id: 'test-rose',
                    label: 'Rose',
                    cost: 1,
                    category: 'classic',
                    emoji: '🌹',
                  ),
                  quantity: 1,
                  sender: 'Test sender',
                ),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pump();
    final sender = find.text('Test sender sent Rose');
    final context = tester.element(sender);
    final style = DefaultTextStyle.of(context).style;
    expect(style.decoration, TextDecoration.none);
    expect(style.color, Colors.white);
    await tester.tap(sender, warnIfMissed: false);
    expect(taps, 1);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
