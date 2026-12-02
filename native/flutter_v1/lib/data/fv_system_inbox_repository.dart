import 'package:supabase_flutter/supabase_flutter.dart';

/// Published public updates and account-scoped, server-confirmed milestones.
class FvSystemNotice {
  const FvSystemNotice({
    required this.id,
    required this.title,
    required this.summary,
    this.versionLabel,
    this.publishedAt,
  });

  final String id;
  final String title;
  final String summary;
  final String? versionLabel;
  final DateTime? publishedAt;

  factory FvSystemNotice.fromRow(Map<String, dynamic> row) {
    final rawTitle = (row['title']?.toString() ?? '').trim();
    final rawVersion = (row['version_label']?.toString() ?? '').trim();
    return FvSystemNotice(
      id: row['id']?.toString() ?? '',
      title: rawTitle.isEmpty ? 'Fameverse update' : rawTitle,
      summary: (row['summary']?.toString() ?? '').trim(),
      versionLabel: rawVersion.isEmpty ? null : rawVersion,
      publishedAt: DateTime.tryParse(row['published_at']?.toString() ?? ''),
    );
  }
}

/// A stable, single notice derived from the existing server-side unlock.
FvSystemNotice? fvFirstVerseCompletionNotice(dynamic response) {
  if (response is! List || response.length != 1) return null;
  final row = response.single;
  if (row is! Map ||
      row['enrolled'] != true ||
      row['member_status'] != 'earned' ||
      row['badge_unlocked'] != true) {
    return null;
  }
  final total = row['required_total'];
  final completed = row['completed_required'];
  final unlockedAt = DateTime.tryParse(
    row['badge_unlocked_at']?.toString() ?? '',
  );
  if (total is! int ||
      total <= 0 ||
      completed is! int ||
      completed < total ||
      unlockedAt == null) {
    return null;
  }
  return FvSystemNotice(
    id: 'first-verse-earned',
    title: 'First Verse unlocked',
    summary: 'Congratulations! You earned your First Verse badge.',
    publishedAt: unlockedAt,
  );
}

abstract class FvSystemInboxRepository {
  Future<List<FvSystemNotice>> loadForUser(String userId);
}

class SupabaseFvSystemInboxRepository implements FvSystemInboxRepository {
  const SupabaseFvSystemInboxRepository(this.client);

  final SupabaseClient client;

  @override
  Future<List<FvSystemNotice>> loadForUser(String userId) async {
    // Never keep account-specific screens alive across an auth switch.
    if (userId.isEmpty || client.auth.currentUser?.id != userId) {
      throw StateError('Inbox session does not match the signed-in account.');
    }

    final sessionToken = client.auth.currentSession?.accessToken;
    if (sessionToken == null || sessionToken.isEmpty) {
      throw StateError('Inbox session is unavailable.');
    }

    // Public notices are read-only and filtered by RLS.
    final rows = await client
        .from('app_update_notices')
        .select('id,title,summary,version_label,published_at')
        .eq('active', true)
        .order('published_at', ascending: false)
        .limit(25);
    _verifySession(userId, sessionToken);
    // This RPC derives the account from auth.uid() and enforces signed policy
    // and non-staff eligibility. Never accept a target account parameter.
    final status = await client.rpc('get_beta_program_status');
    _verifySession(userId, sessionToken);
    final milestone = fvFirstVerseCompletionNotice(status);
    final notices = rows.map(FvSystemNotice.fromRow).toList();
    if (milestone != null) notices.add(milestone);
    final oldest = DateTime.fromMillisecondsSinceEpoch(0, isUtc: true);
    notices.sort((a, b) {
      final dateOrder = (b.publishedAt ?? oldest).compareTo(
        a.publishedAt ?? oldest,
      );
      return dateOrder == 0 ? a.id.compareTo(b.id) : dateOrder;
    });
    return List<FvSystemNotice>.unmodifiable(notices);
  }

  void _verifySession(String userId, String token) {
    if (client.auth.currentUser?.id != userId ||
        client.auth.currentSession?.accessToken != token) {
      throw StateError('Inbox session changed during the request.');
    }
  }
}
