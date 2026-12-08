import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// The database, not the device clock, decides the qualifying UTC day.
/// Coalesce concurrent requests, but never cache a failed daily open.
class FvDailyOpenRecorder {
  FvDailyOpenRecorder({required this.currentUserId, required this.submit});

  final String? Function() currentUserId;
  final Future<void> Function() submit;
  final Map<String, Future<void>> _pending = {};

  Future<void> record(String userId) async {
    try {
      if (currentUserId() != userId) return;
      final existing = _pending[userId];
      if (existing != null) {
        await existing;
        return;
      }
      final request = _recordCurrent(userId);
      _pending[userId] = request;
      try {
        await request;
      } finally {
        if (identical(_pending[userId], request)) _pending.remove(userId);
      }
    } catch (_) {
      // Streak tracking is optional to startup; retry on the next open/resume.
      debugPrint('Fameverse daily open could not be recorded.');
    }
  }

  Future<void> _recordCurrent(String userId) async {
    if (currentUserId() != userId) return;
    await submit().timeout(const Duration(seconds: 5));
  }
}

final fvDailyOpenRecorder = FvDailyOpenRecorder(
  currentUserId: () => Supabase.instance.client.auth.currentUser?.id,
  submit: () async {
    await Supabase.instance.client.rpc('record_daily_open');
  },
);
