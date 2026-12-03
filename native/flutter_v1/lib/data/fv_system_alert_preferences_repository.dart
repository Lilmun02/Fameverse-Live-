import 'package:supabase_flutter/supabase_flutter.dart';

abstract interface class FvSystemAlertPreferencesRepository {
  Future<bool> load(String accountId);
  Future<bool> setOptedIn(String accountId, bool optedIn);
}

class SupabaseFvSystemAlertPreferencesRepository
    implements FvSystemAlertPreferencesRepository {
  const SupabaseFvSystemAlertPreferencesRepository(this._client);

  final SupabaseClient _client;
  static const _table = 'system_alert_preferences';
  static const _columns = 'user_id,opted_in';

  void _requireAccount(String accountId) {
    final session = _client.auth.currentSession;
    if (accountId.isEmpty ||
        session == null ||
        session.isExpired ||
        session.user.id != accountId) {
      throw StateError('Alert preference requires the original account.');
    }
  }

  bool _readRow(Map<String, dynamic> row, String accountId) {
    final optedIn = row['opted_in'];
    if (row['user_id'] != accountId || optedIn is! bool) {
      throw StateError('Alert preference could not be verified.');
    }
    return optedIn;
  }

  @override
  Future<bool> load(String accountId) async {
    _requireAccount(accountId);
    final row = await _client
        .from(_table)
        .select(_columns)
        .eq('user_id', accountId)
        .maybeSingle();
    _requireAccount(accountId);
    return row == null ? false : _readRow(row, accountId);
  }

  @override
  Future<bool> setOptedIn(String accountId, bool optedIn) async {
    _requireAccount(accountId);
    final rows = await _client
        .from(_table)
        .upsert({
          'user_id': accountId,
          'opted_in': optedIn,
        }, onConflict: 'user_id')
        .select(_columns);
    _requireAccount(accountId);
    if (rows.length != 1 || _readRow(rows.single, accountId) != optedIn) {
      throw StateError('Alert preference change could not be verified.');
    }
    return optedIn;
  }
}
