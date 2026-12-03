import 'package:supabase_flutter/supabase_flutter.dart';

const _firstVerseEarned = 'first-verse-earned';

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
    id: _firstVerseEarned,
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
    final privateNotices = await _loadPrivateNotices(userId);
    _verifySession(userId, sessionToken);
    final notices = rows.map(FvSystemNotice.fromRow).toList()
      ..addAll(privateNotices.values);
    if (!privateNotices.containsKey(_firstVerseEarned)) {
      // Legacy fallback: the currently published client derives this notice from
      // the signed-policy, non-staff RPC. A durable event takes precedence.
      final status = await client.rpc('get_beta_program_status');
      _verifySession(userId, sessionToken);
      final milestone = fvFirstVerseCompletionNotice(status);
      if (milestone != null) notices.add(milestone);
    }
    final oldest = DateTime.fromMillisecondsSinceEpoch(0, isUtc: true);
    notices.sort((a, b) {
      final dateOrder = (b.publishedAt ?? oldest).compareTo(
        a.publishedAt ?? oldest,
      );
      return dateOrder == 0 ? a.id.compareTo(b.id) : dateOrder;
    });
    return List<FvSystemNotice>.unmodifiable(notices);
  }

  Future<Map<String, FvSystemNotice>> _loadPrivateNotices(String userId) async {
    final List<Map<String, dynamic>> rows;
    try {
      rows = await client
          .from('fv_system_user_notices')
          .select('id,user_id,event_key,title,body,published_at')
          .eq('user_id', userId)
          .order('published_at', ascending: false)
          .limit(25);
    } on PostgrestException catch (error) {
      // Older backends do not have the table yet. Do not mask permission errors.
      if (error.code == 'PGRST205' || error.code == '42P01') return const {};
      rethrow;
    }
    final notices = <String, FvSystemNotice>{};
    for (final row in rows) {
      if (row['user_id'] != userId) continue;
      final id = row['id']?.toString().trim() ?? '';
      final key = row['event_key']?.toString().trim() ?? '';
      final title = row['title']?.toString().trim() ?? '';
      final body = row['body']?.toString().trim() ?? '';
      final published = DateTime.tryParse(
        row['published_at']?.toString() ?? '',
      );
      if (id.isEmpty ||
          key.isEmpty ||
          title.isEmpty ||
          body.isEmpty ||
          published == null) {
        continue;
      }
      notices.putIfAbsent(
        key,
        () => FvSystemNotice(
          id: 'private-$id',
          title: title,
          summary: body,
          publishedAt: published,
        ),
      );
    }
    return notices;
  }

  void _verifySession(String userId, String token) {
    if (client.auth.currentUser?.id != userId ||
        client.auth.currentSession?.accessToken != token) {
      throw StateError('Inbox session changed during the request.');
    }
  }
}
