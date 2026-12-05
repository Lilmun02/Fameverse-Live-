import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fameverse_live_backend.dart';
import 'native_live_profile_sheet.dart';

/// Resolve the actual account before opening the existing Live profile sheet.
Future<void> showNativeLiveCommentProfile({
  required BuildContext context,
  required FameverseLiveBackend liveBackend,
  required FvIdentity identity,
  required String roomId,
  required String userId,
  FameverseBackend? backend,
}) async {
  if (userId.trim().isEmpty) return;
  try {
    final profiles =
        backend ?? SupabaseFameverseBackend(Supabase.instance.client);
    final profile = await profiles.loadProfile(userId);
    if (!context.mounted) return;
    if (profile == null || profile.id != userId) {
      throw StateError('Live comment profile unavailable');
    }
    await showNativeLiveProfileSheet(
      context: context,
      liveBackend: liveBackend,
      backend: profiles,
      identity: identity,
      roomId: roomId,
      profile: profile,
    );
  } catch (_) {
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Could not open this profile. Try again.')),
    );
  }
}
