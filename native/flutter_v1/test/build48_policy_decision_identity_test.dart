import 'package:fameverse_live/data/fv_policy_acceptance_service.dart';
import 'package:fameverse_live/data/fv_policy_access.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const version = FvPolicyAcceptanceService.requiredPolicyVersion;
  FvPolicyAccess reply(String id, {String policy = version}) => FvPolicyAccess(
    accountId: id,
    policyVersion: policy,
    decision: FvPolicyDecision.accepted,
    verifiedForAccount: true,
  );

  test(
    'old policy screen never writes a decision to the new session',
    () async {
      var attempts = 0;
      await expectLater(
        submitVerifiedPolicyDecision(
          expectedAccountId: 'old',
          policyVersion: version,
          accept: true,
          currentAccountId: () => 'new',
          persist: (_, _) async {
            attempts++;
          },
          refresh: () async => reply('new'),
        ),
        throwsStateError,
      );
      expect(attempts, 0);
    },
  );

  test('does not verify or dismiss after identity changes in flight', () async {
    var current = 'old';
    var reads = 0;
    await expectLater(
      submitVerifiedPolicyDecision(
        expectedAccountId: 'old',
        policyVersion: version,
        accept: true,
        currentAccountId: () => current,
        persist: (id, accept) async {
          expect((id, accept), ('old', true));
          current = 'new';
        },
        refresh: () async {
          reads++;
          return reply('old');
        },
      ),
      throwsStateError,
    );
    expect(reads, 0);
  });

  test('same account and revision must verify after saving', () async {
    Future<FvPolicyAccess> save(FvPolicyAccess response) =>
        submitVerifiedPolicyDecision(
          expectedAccountId: 'old',
          policyVersion: version,
          accept: true,
          currentAccountId: () => 'old',
          persist: (_, _) async {},
          refresh: () async => response,
        );
    expect((await save(reply('old'))).hasAccepted, isTrue);
    await expectLater(
      save(reply('old', policy: 'different')),
      throwsStateError,
    );
    await expectLater(save(reply('new')), throwsStateError);
  });
}
