import 'dart:async';

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fameverse_live_backend.dart';
import 'native_live_components.dart';

part 'native_live_gifter_progress_part.dart';

Future<void> showNativeLiveProfileSheet({
  required BuildContext context,
  required FameverseLiveBackend liveBackend,
  required FvIdentity identity,
  required String roomId,
  required FvProfile profile,
  FameverseBackend? backend,
  ValueChanged<bool>? onFollowingChanged,
}) {
  final resolvedBackend = backend ??
      (liveBackend is SupabaseFameverseLiveBackend
          ? SupabaseFameverseBackend(Supabase.instance.client)
          : null);
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (context) => NativeLiveProfileSheet(
      liveBackend: liveBackend,
      backend: resolvedBackend,
      identity: identity,
      roomId: roomId,
      profile: profile,
      onFollowingChanged: onFollowingChanged,
    ),
  );
}

class NativeLiveProfileSheet extends StatefulWidget {
  const NativeLiveProfileSheet({
    required this.liveBackend,
    required this.identity,
    required this.roomId,
    required this.profile,
    this.backend,
    this.onFollowingChanged,
    this.publicGifterLevelLoader,
    super.key,
  });

  final FameverseLiveBackend liveBackend;
  final FameverseBackend? backend;
  final FvIdentity identity;
  final String roomId;
  final FvProfile profile;
  final ValueChanged<bool>? onFollowingChanged;
  final Future<int?> Function(String, String)? publicGifterLevelLoader;

  @override
  State<NativeLiveProfileSheet> createState() => _NativeLiveProfileSheetState();
}

class _NativeLiveProfileSheetState extends State<NativeLiveProfileSheet> {
  bool _loading = true;
  bool _followBusy = false;
  String? _error;
  FvViewerIdentityStats? _stats;
  int? _publicGifterLevel;
  FvFollowNetwork? _viewerNetwork;
  FvFollowNetwork? _targetNetwork;

  bool get _isSelf => widget.identity.id == widget.profile.id;

  bool get _isFollowing =>
      _viewerNetwork?.followingIds.contains(widget.profile.id) ?? false;

  bool get _isFollower =>
      _viewerNetwork?.followerIds.contains(widget.profile.id) ?? false;

  String get _relationshipLabel {
    if (_isFollowing) return 'Following';
    if (_isFollower) return 'Follow back';
    return 'Follow';
  }

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<int?> _loadPublicGifterLevel() async {
    try {
      final loader = widget.publicGifterLevelLoader;
      if (loader != null) {
        return await loader(widget.roomId, widget.profile.id);
      }
      if (widget.liveBackend is! SupabaseFameverseLiveBackend) return null;
      final rows = await Supabase.instance.client
          .rpc(
            'get_live_viewer_identity_stats',
            params: {
              'p_room_id': widget.roomId,
              'p_user_ids': [widget.profile.id],
            },
          )
          .select('gifter_level')
          .gt('total_coins_sent', 0);
      if (rows.isEmpty) return null;
      return (rows.first['gifter_level'] as num?)?.toInt();
    } catch (_) {
      // No earned level is displayed when it cannot be verified.
      return null;
    }
  }

  Future<void> _load() async {
    try {
      final statsFuture = _isSelf
          ? widget.liveBackend.loadViewerIdentityStats(
              roomId: widget.roomId,
              userIds: <String>[widget.identity.id],
            )
          : Future<List<FvViewerIdentityStats>>.value(
              const <FvViewerIdentityStats>[],
            );
      final backend = widget.backend;
      final viewerNetworkFuture = backend == null
          ? Future<FvFollowNetwork?>.value(null)
          : backend.loadFollowNetwork(widget.identity.id);
      final results = await Future.wait<dynamic>(<Future<dynamic>>[
        statsFuture,
        viewerNetworkFuture,
        _isSelf ? Future<int?>.value(null) : _loadPublicGifterLevel(),
      ]);
      if (!mounted) return;
      final stats = (results[0] as List<FvViewerIdentityStats>);
      setState(() {
        _stats = stats.isEmpty ? null : stats.first;
        _publicGifterLevel = results[2] as int?;
        _viewerNetwork = results[1] as FvFollowNetwork?;
        _targetNetwork = _isSelf ? _viewerNetwork : null;
        _loading = false;
        _error = null;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Live profile details could not refresh right now.';
      });
    }
  }

  Future<void> _toggleFollow() async {
    final backend = widget.backend;
    if (_isSelf || backend == null || _followBusy) return;
    final next = !_isFollowing;
    setState(() => _followBusy = true);
    try {
      await backend.setFollowing(
        userId: widget.identity.id,
        targetId: widget.profile.id,
        following: next,
      );
      final network = await backend.loadFollowNetwork(widget.identity.id);
      if (!mounted) return;
      setState(() => _viewerNetwork = network);
      widget.onFollowingChanged?.call(
        network.followingIds.contains(widget.profile.id),
      );
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            const SnackBar(content: Text('Follow state could not update.')),
          );
      }
    } finally {
      if (mounted) setState(() => _followBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final stats = _stats;
    final badge = fvNativeGifterBadgeFor(
      level: stats?.gifterLevel ?? 1,
      totalCoinsSent: stats?.totalCoinsSent ?? 0,
    );

    return SafeArea(
      child: Container(
        key: const Key('native-live-profile-sheet'),
        margin: const EdgeInsets.fromLTRB(10, 0, 10, 8),
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * (_isSelf ? .52 : .42),
        ),
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 24),
        decoration: BoxDecoration(
          color: const Color(0xFF130D18),
          borderRadius: BorderRadius.circular(28),
          border: Border.all(color: const Color(0xFF4A3456)),
          boxShadow: const [BoxShadow(color: Colors.black54, blurRadius: 28)],
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 44,
                height: 5,
                decoration: BoxDecoration(
                  color: Colors.white24,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              const SizedBox(height: 18),
              NativeProfileAvatar(
                profile: widget.profile,
                radius: _isSelf ? 36 : 28,
              ),
              if (_isSelf) ...[
                const SizedBox(height: 12),
                Text(
                  widget.profile.displayName,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  widget.profile.handle,
                  style: const TextStyle(
                    color: Color(0xFFAFA2B5),
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
              if (widget.profile.bio.trim().isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(
                  widget.profile.bio.trim(),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Color(0xFFD7CEDA),
                    height: 1.35,
                  ),
                ),
              ],
              const SizedBox(height: 16),
              if (_loading)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 18),
                  child: CircularProgressIndicator(),
                )
              else if (_error != null)
                Text(
                  _error!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Color(0xFFB6A9BC)),
                )
              else if (_isSelf) ...[
                if (_targetNetwork != null) ...[
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: _MiniStat(
                          label: 'Followers',
                          value: '${_targetNetwork!.followers.length}',
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _MiniStat(
                          label: 'Following',
                          value: '${_targetNetwork!.following.length}',
                        ),
                      ),
                    ],
                  ),
                ],
                if (badge != null) ...[
                  const SizedBox(height: 12),
                  _GifterBadgeCard(
                    badge: badge,
                    level: stats!.gifterLevel,
                  ),
                ],
              ],
              if (!_isSelf && _publicGifterLevel != null)
                Text(
                  'Gifter Lv. $_publicGifterLevel',
                  key: const Key('public-gifter-level'),
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              if (!_isSelf && widget.backend != null) ...[
                const SizedBox(height: 16),
                FilledButton(
                  key: const Key('native-live-profile-follow-button'),
                  onPressed: _followBusy || _loading || _error != null
                      ? null
                      : _toggleFollow,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                    backgroundColor: _isFollowing
                        ? const Color(0xFF33243B)
                        : const Color(0xFF7A35C6),
                  ),
                  child: Text(_followBusy ? '…' : _relationshipLabel),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
