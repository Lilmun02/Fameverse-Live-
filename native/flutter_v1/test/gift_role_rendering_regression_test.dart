import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/features/live/native_live_components.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('Fame Burst paints the same clean pixels in every role context', (
    tester,
  ) async {
    final gift = fvGiftById('fame-burst')!;
    final sample = GlobalKey();
    Uint8List? reference;
    for (final (role, platform, tint, decoration) in [
      ('host', TargetPlatform.iOS, Colors.red, TextDecoration.underline),
      ('viewer', TargetPlatform.android, Colors.green, TextDecoration.overline),
      ('cohost', TargetPlatform.iOS, Colors.blue, TextDecoration.underline),
    ]) {
      var finished = 0;
      final leaf = NativeGiftOverlay(
        playback: FvGiftPlayback(gift: gift, quantity: 1, sender: 'Sender'),
        onFinished: () => finished++,
      );
      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey(role),
          theme: ThemeData(platform: platform),
          home: Center(
            child: SizedBox(
              width: 350,
              height: 500,
              child: RepaintBoundary(
                key: sample,
                child: DefaultTextStyle(
                  style: TextStyle(color: tint, decoration: decoration),
                  child: role == 'host'
                      ? Material(type: MaterialType.transparency, child: leaf)
                      : leaf,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 600));
      expect(find.byKey(const Key('canonical-fame-burst')), findsOneWidget);
      expect(find.text(gift.symbol), findsNothing);
      final boundary =
          sample.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await tester.runAsync(boundary.toImage);
      final data = await tester.runAsync(
        () => image!.toByteData(format: ui.ImageByteFormat.rawRgba),
      );
      final pixels = data!.buffer.asUint8List();
      int pixel(int x, int y) => data.getUint32((y * 350 + x) * 4);
      expect(pixel(175, 250), 0xE11D48FF);
      expect(pixel(175, 345), 0);
      expect(pixel(25, 25), 0);
      if (reference != null) expect(pixels, orderedEquals(reference));
      reference = Uint8List.fromList(pixels);
      image!.dispose();
      await tester.pump(const Duration(milliseconds: 2399));
      expect(finished, 0);
      await tester.pump(const Duration(milliseconds: 1));
      expect(finished, 1);
      await tester.pumpWidget(const SizedBox.shrink());
    }
  });
}
