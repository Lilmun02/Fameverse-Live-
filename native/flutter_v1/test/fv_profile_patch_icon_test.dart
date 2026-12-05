import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fameverse_live/features/profile/fv_profile_patch_icon.dart';

void main() {
  testWidgets('OTA profile symbols do not require Material icon fonts', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Row(
          children: [
            FvProfilePatchIcon(FvProfilePatchGlyph.flame, color: Colors.purple),
            FvProfilePatchIcon(FvProfilePatchGlyph.play, color: Colors.purple),
            FvProfilePatchIcon(
              FvProfilePatchGlyph.bookmark,
              color: Colors.purple,
            ),
            FvProfilePatchIcon(
              FvProfilePatchGlyph.bookmarkOutline,
              color: Colors.purple,
            ),
          ],
        ),
      ),
    );
    expect(find.byType(FvProfilePatchIcon), findsNWidgets(4));
    expect(find.byType(Icon), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
