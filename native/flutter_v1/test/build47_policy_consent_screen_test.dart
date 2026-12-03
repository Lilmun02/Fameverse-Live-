import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/data/fv_policy_access.dart';
import 'package:fameverse_live/features/profile/fameverse_policy_consent_screen.dart';

void main() {
  Widget screen({
    required VoidCallback onAccept,
    required VoidCallback onDecline,
    bool busy = false,
    FvPolicyAccess access = const FvPolicyAccess(
      accountId: 'test-account',
      policyVersion: '2026-10',
      decision: FvPolicyDecision.unsigned,
      verifiedForAccount: true,
      withinNoticeWindow: true,
    ),
  }) {
    return MaterialApp(
      home: FameversePolicyConsentScreen(
        busy: busy,
        access: access,
        onAccept: onAccept,
        onDecline: onDecline,
        onBrowseRestricted: () {},
      ),
    );
  }

  testWidgets('acceptance requires a deliberately checked agreement', (
    tester,
  ) async {
    var accepts = 0;
    var declines = 0;
    await tester.pumpWidget(
      screen(onAccept: () => accepts++, onDecline: () => declines++),
    );

    final accept = find.byKey(const Key('build47-accept-policy'));
    expect(tester.widget<FilledButton>(accept).onPressed, isNull);

    final checkbox = find.byKey(const Key('build47-policy-checkbox'));
    await tester.ensureVisible(checkbox);
    await tester.tap(checkbox);
    await tester.pump();

    expect(tester.widget<FilledButton>(accept).onPressed, isNotNull);
    await tester.ensureVisible(accept);
    await tester.tap(accept);
    expect(accepts, 1);
    expect(declines, 0);
  });

  testWidgets('a checked agreement does not transfer to another account', (
    tester,
  ) async {
    var accepts = 0;
    await tester.pumpWidget(
      screen(onAccept: () => accepts++, onDecline: () {}),
    );
    final checkbox = find.byKey(const Key('build47-policy-checkbox'));
    final accept = find.byKey(const Key('build47-accept-policy'));
    await tester.ensureVisible(checkbox);
    await tester.tap(checkbox);
    await tester.pump();
    expect(tester.widget<FilledButton>(accept).onPressed, isNotNull);

    await tester.pumpWidget(
      screen(
        onAccept: () => accepts++,
        onDecline: () {},
        access: const FvPolicyAccess(
          accountId: 'second-account',
          policyVersion: '2026-10',
          decision: FvPolicyDecision.unsigned,
          verifiedForAccount: true,
        ),
      ),
    );
    expect(tester.widget<CheckboxListTile>(checkbox).value, isFalse);
    expect(tester.widget<FilledButton>(accept).onPressed, isNull);
    expect(accepts, 0);
  });

  testWidgets('another policy revision cannot reuse the displayed checkbox', (
    tester,
  ) async {
    await tester.pumpWidget(
      screen(
        onAccept: () {},
        onDecline: () {},
        access: const FvPolicyAccess(
          accountId: 'test-account',
          policyVersion: 'not-the-displayed-policy',
          decision: FvPolicyDecision.unsigned,
          verifiedForAccount: true,
        ),
      ),
    );
    final checkbox = find.byKey(const Key('build47-policy-checkbox'));
    final accept = find.byKey(const Key('build47-accept-policy'));
    await tester.ensureVisible(checkbox);
    await tester.tap(checkbox);
    await tester.pump();
    expect(tester.widget<FilledButton>(accept).onPressed, isNull);
  });

  testWidgets('decline is not confused with acceptance', (tester) async {
    var accepts = 0;
    var declines = 0;
    await tester.pumpWidget(
      screen(onAccept: () => accepts++, onDecline: () => declines++),
    );
    final decline = find.byKey(const Key('build47-decline-policy'));
    await tester.ensureVisible(decline);
    await tester.pumpAndSettle();
    await tester.tap(decline);
    await tester.pump();
    expect(accepts, 0);
    expect(declines, 1);
  });

  testWidgets('expired notice needs support, not self-acceptance', (
    tester,
  ) async {
    await tester.pumpWidget(
      screen(
        onAccept: () {},
        onDecline: () {},
        access: const FvPolicyAccess(
          accountId: 'test-account',
          policyVersion: '2026-10',
          decision: FvPolicyDecision.unsigned,
          verifiedForAccount: true,
          requiresSupport: true,
        ),
      ),
    );
    final accept = find.byKey(const Key('build47-accept-policy'));
    expect(tester.widget<FilledButton>(accept).onPressed, isNull);
    expect(find.textContaining('Monday'), findsWidgets);
  });

  testWidgets('busy state disables every decision control', (tester) async {
    await tester.pumpWidget(
      screen(onAccept: () {}, onDecline: () {}, busy: true),
    );
    final accept = find.byKey(const Key('build47-accept-policy'));
    final decline = find.byKey(const Key('build47-decline-policy'));
    final limited = find.byKey(const Key('build47-limited-browsing'));
    expect(tester.widget<FilledButton>(accept).onPressed, isNull);
    expect(tester.widget<OutlinedButton>(decline).onPressed, isNull);
    await tester.scrollUntilVisible(
      limited,
      150,
      scrollable: find.byType(Scrollable).first,
    );
    expect(tester.widget<TextButton>(limited).onPressed, isNull);
  });
}
