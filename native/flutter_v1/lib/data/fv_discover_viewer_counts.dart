import 'package:supabase_flutter/supabase_flutter.dart';

Map<String, int> fvParseDiscoverViewerCounts(dynamic response) {
  if (response is! Map) return {};
  final raw = response['counts'];
  if (raw is! Map) return {};
  return {
    for (final entry in raw.entries)
      if (entry.key is String && entry.value is int && entry.value >= 0)
        entry.key as String: entry.value as int,
  };
}

/// Counts are additive. An unavailable count cannot hide a live room.
Future<Map<String, int>> fvLoadDiscoverViewerCounts(
  SupabaseClient client,
  String userId,
) async {
  final token = client.auth.currentSession?.accessToken;
  if (token == null || client.auth.currentUser?.id != userId) return {};
  try {
    final result = await client.functions
        .invoke('live-viewer-counts')
        .timeout(const Duration(seconds: 4));
    if (client.auth.currentUser?.id != userId ||
        client.auth.currentSession?.accessToken != token) {
      return {};
    }
    return fvParseDiscoverViewerCounts(result.data);
  } catch (_) {
    return {};
  }
}
