import 'package:supabase_flutter/supabase_flutter.dart';

class FvLivePreferenceDraft {
  const FvLivePreferenceDraft({required this.title, required this.goal});

  final String title;
  final String goal;

  static const titleLimit = 80;
  static const goalLimit = 60;
  static const empty = FvLivePreferenceDraft(title: '', goal: '');

  factory FvLivePreferenceDraft.fromRow(Map<String, dynamic> row) =>
      FvLivePreferenceDraft(
        title: row['title'] as String,
        goal: row['goal'] as String,
      );
}

abstract interface class FvLivePreferencesRepository {
  Future<FvLivePreferenceDraft> load(String accountId);
  Future<FvLivePreferenceDraft> save(
    String accountId,
    FvLivePreferenceDraft draft,
  );
}

class SupabaseFvLivePreferencesRepository
    implements FvLivePreferencesRepository {
  const SupabaseFvLivePreferencesRepository(this._client);

  final SupabaseClient _client;
  static const _table = 'creator_live_drafts';
  static const _returning = 'user_id,title,goal';

  void _requireAccount(String accountId) {
    final session = _client.auth.currentSession;
    if (accountId.isEmpty ||
        session == null ||
        session.isExpired ||
        session.user.id != accountId) {
      throw StateError('Live draft requires the original signed-in account.');
    }
  }

  FvLivePreferenceDraft _readRow(Map<String, dynamic> row, String accountId) {
    _requireAccount(accountId);
    if (row['user_id'] != accountId) {
      throw StateError('Live draft response does not match the account.');
    }
    return FvLivePreferenceDraft.fromRow(row);
  }

  Map<String, dynamic>? _oneOrNone(List<Map<String, dynamic>> rows) {
    if (rows.isEmpty) return null;
    if (rows.length == 1) return rows.single;
    throw StateError('Multiple live drafts were returned.');
  }

  @override
  Future<FvLivePreferenceDraft> load(String accountId) async {
    _requireAccount(accountId);
    final row = await _client
        .from(_table)
        .select(_returning)
        .eq('user_id', accountId)
        .maybeSingle();
    _requireAccount(accountId);
    return row == null ? FvLivePreferenceDraft.empty : _readRow(row, accountId);
  }

  @override
  Future<FvLivePreferenceDraft> save(
    String accountId,
    FvLivePreferenceDraft draft,
  ) async {
    _requireAccount(accountId);
    final title = draft.title.trim();
    final goal = draft.goal.trim();
    if (title.length > FvLivePreferenceDraft.titleLimit ||
        goal.length > FvLivePreferenceDraft.goalLimit) {
      throw ArgumentError('Live title or goal is too long.');
    }
    final changes = {
      'title': title,
      'goal': goal,
      'updated_at': DateTime.now().toUtc().toIso8601String(),
    };

    Future<Map<String, dynamic>?> updateExisting() async {
      _requireAccount(accountId);
      final rows = await _client
          .from(_table)
          .update(changes)
          .eq('user_id', accountId)
          .select(_returning);
      return _oneOrNone(rows);
    }

    var row = await updateExisting();
    _requireAccount(accountId);
    if (row == null) {
      // INSERT only if the row does not exist. A concurrent creation is never
      // overwritten by this step; retry the column-specific update instead.
      final inserted = await _client
          .from(_table)
          .upsert(
            {'user_id': accountId, ...changes},
            onConflict: 'user_id',
            ignoreDuplicates: true,
            defaultToNull: false,
          )
          .select(_returning);
      _requireAccount(accountId);
      row = _oneOrNone(inserted) ?? await updateExisting();
    }
    if (row == null) throw StateError('The live draft could not be saved.');
    final saved = _readRow(row, accountId);
    if (saved.title != title || saved.goal != goal) {
      throw StateError('The saved live draft could not be verified.');
    }
    return saved;
  }
}
