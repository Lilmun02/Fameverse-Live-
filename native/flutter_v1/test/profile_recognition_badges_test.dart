import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/features/profile/profile_recognition_badges.dart';

void main() {
  testWidgets('awarded Pioneer is visible', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ProfileRecognitionBadges(
            userId: 'pioneer-user',
            awardLoader: (id) async => ['verse_pioneer'],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.byKey(const Key('verse-pioneer-profile-badge')),
      findsOneWidget,
    );
    expect(find.text('VERSE PIONEER'), findsOneWidget);
  });

  testWidgets('only a server-issued Appreciation Badge appears', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              ProfileRecognitionBadges(
                userId: 'badge-recipient',
                awardLoader: (id) async => ['appreciation', 'verse_pioneer'],
              ),
              ProfileRecognitionBadges(
                userId: 'other-user',
                awardLoader: (id) async => ['unknown_badge'],
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('appreciation-profile-badge')), findsOneWidget);
    expect(
      find.byKey(const Key('verse-pioneer-profile-badge')),
      findsOneWidget,
    );
    expect(find.byTooltip('Appreciation Badge'), findsOneWidget);
  });

  testWidgets('unawarded profiles hide Pioneer', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ProfileRecognitionBadges(
            userId: 'other-user',
            awardLoader: (id) async => const [],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('verse-pioneer-profile-badge')), findsNothing);
  });

  testWidgets('badge fetch failure is visible during QA', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ProfileRecognitionBadges(
            userId: 'offline-user',
            awardLoader: (id) async => throw StateError('network unavailable'),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text('Recognition badge unavailable. Pull to refresh.'),
      findsOneWidget,
    );
  });
}
