import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/features/profile/fv_running_patch_title.dart';

void main() {
  test('labels the running patch and never guesses a downloaded patch', () {
    expect(fvRunningPatchLabel(null), 'Settings · Base release');
    expect(fvRunningPatchLabel(1), 'Settings · OTA Patch 001');
    expect(fvRunningPatchLabel(3), 'Settings · OTA Patch 003');
    expect(fvRunningPatchLabel(1234), 'Settings · OTA Patch 1234');
  });

  testWidgets('Settings uses the resolved running patch title', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          appBar: AppBar(
            title: FvRunningPatchTitle(
              loadTitle: () async => fvRunningPatchLabel(3),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Settings · OTA Patch 003'), findsOneWidget);
    expect(find.text('Settings · OTA Patch 001'), findsNothing);
  });
}
