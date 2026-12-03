import 'package:supabase_flutter/supabase_flutter.dart';

import 'fv_policy_access.dart';

/// Read existing consent first. A write is needed only for a confirmed empty
/// response, never for an RPC error, malformed response or signed account.
Future<dynamic> readOrStartPolicyNotice({
  required Future<dynamic> Function() read,
  required Future<void> Function() startNotice,
  required bool Function() isCurrentAccount,
}) async {
  final existing = await read();
  if (!isCurrentAccount()) throw StateError('Policy account changed');
  if (existing is! List || existing.isNotEmpty) return existing;

  await startNotice();
  if (!isCurrentAccount()) throw StateError('Policy account changed');
  final created = await read();
  if (!isCurrentAccount()) throw StateError('Policy account changed');
  return created;
}

/// Binds the decision to the account whose policy screen was displayed.
Future<FvPolicyAccess> submitVerifiedPolicyDecision({
  required bool accept,
  required String expectedAccountId,
  required String policyVersion,
  required String? Function() currentAccountId,
  required Future<void> Function(String accountId, bool accept) persist,
  required Future<FvPolicyAccess> Function() refresh,
}) async {
  void verifySession() {
    if (expectedAccountId.isEmpty || currentAccountId() != expectedAccountId) {
      throw StateError('Policy account changed');
    }
  }

  verifySession();
  await persist(expectedAccountId, accept);
  verifySession();
  final verified = await refresh();
  verifySession();
  if (verified.accountId != expectedAccountId ||
      verified.policyVersion != policyVersion ||
      !verified.verifiedForAccount ||
      verified.decision !=
          (accept ? FvPolicyDecision.accepted : FvPolicyDecision.declined)) {
    throw StateError('Policy decision could not be verified.');
  }
  return verified;
}

/// Per-account notice and policy decision. The first notice, 7-day warning,
/// 3-day grace and 10-day restriction are calculated in Supabase server time.
class FvPolicyAcceptanceService {
  const FvPolicyAcceptanceService(this.client);

  final SupabaseClient client;

  static const requiredPolicyVersion = '2026-10';

  Future<FvPolicyAccess> submitDecision({
    required bool accept,
    required String expectedAccountId,
  }) => submitVerifiedPolicyDecision(
    accept: accept,
    expectedAccountId: expectedAccountId,
    policyVersion: requiredPolicyVersion,
    currentAccountId: () => client.auth.currentUser?.id,
    persist: (accountId, decision) async {
      // RLS independently checks the row against the authenticated account.
      await client.from('policy_acceptances').upsert({
        'user_id': accountId,
        'policy_version': requiredPolicyVersion,
        'decision': decision ? 'accepted' : 'declined',
      }, onConflict: 'user_id,policy_version');
    },
    refresh: loadCurrent,
  );

  Future<FvPolicyAccess> loadCurrent() async {
    final user = client.auth.currentUser;
    if (user == null) {
      return const FvPolicyAccess(
        accountId: '',
        policyVersion: requiredPolicyVersion,
        decision: FvPolicyDecision.unavailable,
        verifiedForAccount: false,
      );
    }
    try {
      final raw = await readOrStartPolicyNotice(
        read: () async => client.rpc(
          'get_my_fameverse_policy_status',
          params: {'p_policy_version': requiredPolicyVersion},
        ),
        startNotice: () async {
          await client
              .from('policy_acceptances')
              .upsert(
                {
                  'user_id': user.id,
                  'policy_version': requiredPolicyVersion,
                  'decision': 'unsigned',
                },
                onConflict: 'user_id,policy_version',
                ignoreDuplicates: true,
              );
        },
        isCurrentAccount: () => client.auth.currentUser?.id == user.id,
      );
      Map<String, dynamic>? record;
      if (raw is List && raw.length == 1 && raw.first is Map) {
        record = Map<String, dynamic>.from(raw.first as Map);
      } else if (raw is Map) {
        record = Map<String, dynamic>.from(raw);
      }

      final matched =
          record != null &&
          record['user_id']?.toString() == user.id &&
          record['policy_version'] == requiredPolicyVersion;
      final decision = switch (record?['decision']) {
        'accepted' => FvPolicyDecision.accepted,
        'declined' => FvPolicyDecision.declined,
        'unsigned' => FvPolicyDecision.unsigned,
        _ => FvPolicyDecision.unavailable,
      };
      final phase = record?['phase']?.toString();
      return FvPolicyAccess(
        accountId: user.id,
        policyVersion: requiredPolicyVersion,
        decision: decision,
        verifiedForAccount: matched && decision != FvPolicyDecision.unavailable,
        withinNoticeWindow:
            matched &&
            decision == FvPolicyDecision.unsigned &&
            record['can_use_restricted'] == true,
        isGracePeriod: matched && phase == 'grace',
        requiresSupport: matched && record['requires_support'] == true,
        noticeStartedAt: _parseDate(record?['notice_started_at']),
        graceStartsAt: _parseDate(record?['grace_starts_at']),
        noticeEndsAt: _parseDate(record?['notice_ends_at']),
      );
    } catch (_) {
      // Never manufacture a 10-day extension when the backend is unreachable.
      return FvPolicyAccess(
        accountId: user.id,
        policyVersion: requiredPolicyVersion,
        decision: FvPolicyDecision.unavailable,
        verifiedForAccount: false,
      );
    }
  }

  static DateTime? _parseDate(Object? raw) =>
      raw == null ? null : DateTime.tryParse(raw.toString())?.toUtc();
}
