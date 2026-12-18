import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../lib/features/profile/settings_actions.dart';

void main() {
  for (final topic in SettingsTopic.values) {
    testWidgets('Open and use ${topic.name}', (tester) async {
      var policies = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => showSettingsTopic(
                  context,
                  topic,
                  userId: 'sample',
                  onPolicies: () => policies++,
                ),
                child: const Text('Open'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      switch (topic) {
        case SettingsTopic.security:
          await tester.tap(find.text('Sign out other devices'));
          await tester.pumpAndSettle();
          expect(find.text('Sign out other devices?'), findsOneWidget);
          await tester.tap(find.text('Cancel'));
          await tester.pumpAndSettle();
          expect(find.byType(AlertDialog), findsNothing);
        case SettingsTopic.privacy:
          await tester.tap(find.text('Read privacy policy and terms'));
          await tester.pumpAndSettle();
          expect(policies, 1);
        case SettingsTopic.live:
          expect(find.text('Open app permissions'), findsOneWidget);
        case SettingsTopic.help:
          await tester.tap(find.text('My balance is unavailable'));
          await tester.pumpAndSettle();
          expect(find.textContaining('Check your connection'), findsOneWidget);
      }
      expect(tester.takeException(), isNull);
    });
  }
}
