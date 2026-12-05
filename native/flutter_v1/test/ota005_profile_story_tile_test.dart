import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fameverse_live/features/profile/fv_profile_activity.dart';

void main() {
  testWidgets('Owner can open the real Stories route from portrait tile', (
    tester,
  ) async {
    var opened = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FvProfileStoryTile(
            stories: const [],
            isMine: true,
            onTap: () => opened = true,
          ),
        ),
      ),
    );
    expect(find.text('Add story'), findsOneWidget);
    final ratio = tester.widget<AspectRatio>(find.byType(AspectRatio));
    expect(ratio.aspectRatio, 9 / 16);
    await tester.tap(find.text('Add story'));
    expect(opened, isTrue);
  });

  testWidgets('Visitor cannot create a Story on another profile', (
    tester,
  ) async {
    var opened = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FvProfileStoryTile(
            stories: const [],
            isMine: false,
            onTap: () => opened = true,
          ),
        ),
      ),
    );
    expect(find.text('Add story'), findsNothing);
    expect(find.text('No active stories'), findsOneWidget);
    await tester.tap(find.text('No active stories'));
    expect(opened, isFalse);
  });
}
