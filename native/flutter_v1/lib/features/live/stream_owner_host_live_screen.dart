import 'dart:async';

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fameverse_live_backend.dart';
import 'native_live_components.dart';
import 'native_live_profile_sheet.dart';
import 'stream_live_shared.dart';
import 'stream_host_live_screen.dart' as base;

/// Host Live uses the public gift tray in browse-only mode.
class NativeHostLiveScreen extends StatefulWidget {
  const NativeHostLiveScreen({
    required this.liveBackend,
    required this.identity,
    required this.room,
    required this.credentials,
    super.key,
  });

  final FameverseLiveBackend liveBackend;
  final FvIdentity identity;
  final FvLiveRoom room;
  final FvLiveCredentials credentials;

  @override
  State<NativeHostLiveScreen> createState() => _NativeHostLiveScreenState();
}

class _NativeHostLiveScreenState extends State<NativeHostLiveScreen> {
  void _showGiftTray() {
    FocusManager.instance.primaryFocus?.unfocus();
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF140D1B),
      builder: (context) => NativeGiftTray(
        coins: 0,
        canRefill: false,
        onSend: null,
        onRefill: () async => 0,
      ),
    );
  }

  Future<void> _showCommentProfile(String userId) async {
    try {
      final backend = SupabaseFameverseBackend(Supabase.instance.client);
      final profile = userId == widget.identity.id
          ? widget.room.host
          : await backend.loadProfile(userId);
      if (!mounted || profile == null) return;
      await showNativeLiveProfileSheet(
        context: context,
        liveBackend: widget.liveBackend,
        backend: backend,
        identity: widget.identity,
        roomId: widget.room.id,
        profile: profile,
      );
    } catch (_) {
      if (mounted) _message('Profile could not load.');
    }
  }

  void _message(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
  }

  @override
  Widget build(BuildContext context) => FvLiveChatProfileScope(
    onProfileTap: (userId) => unawaited(_showCommentProfile(userId)),
    child: base.NativeHostLiveScreen(
      liveBackend: widget.liveBackend,
      identity: widget.identity,
      room: widget.room,
      credentials: widget.credentials,
      onGiftPressed: _showGiftTray,
    ),
  );
}
