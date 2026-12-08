import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fameverse_story_backend.dart';
import '../../data/fv_daily_open_recorder.dart';
import '../stories/creator_stories_screen.dart';
import 'fv_profile_patch_icon.dart';

class FvProfileStreak extends StatefulWidget {
  const FvProfileStreak({required this.userId, super.key});

  final String userId;

  @override
  State<FvProfileStreak> createState() => _FvProfileStreakState();
}

class _FvProfileStreakState extends State<FvProfileStreak>
    with WidgetsBindingObserver {
  late Future<({int current, int best})?> _snapshot;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _snapshot = _load();
  }

  @override
  void didUpdateWidget(covariant FvProfileStreak oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId) _snapshot = _load();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) {
      setState(() => _snapshot = _load());
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<({int current, int best})?> _load() async {
    final userId = widget.userId;
    try {
      // Await any in-flight own-account daily open before reading the counter.
      // Looking at another person's profile must never credit that person.
      await fvDailyOpenRecorder.record(userId);
      if (!mounted || widget.userId != userId) return null;
      final rows = await Supabase.instance.client.rpc(
        'get_profile_open_streak',
        params: {'p_user_id': userId},
      );
      if (rows is! List || rows.isEmpty || rows.first is! Map) return null;
      final row = rows.first as Map;
      final current = row['current_days'];
      final best = row['best_days'];
      if (current is! int || best is! int) return null;
      return (current: current, best: best);
    } catch (_) {
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<({int current, int best})?>(
      future: _snapshot,
      builder: (context, snapshot) {
        final streak = snapshot.connectionState == ConnectionState.done
            ? snapshot.data
            : null;
        return Row(
          key: const Key('profile-streak'),
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const FvProfilePatchIcon(
              FvProfilePatchGlyph.flame,
              color: Color(0xFFB789FF),
              size: 30,
            ),
            const SizedBox(width: 10),
            Text(
              streak == null ? 'Streak —' : '${streak.current} days',
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            const SizedBox(width: 12),
            Text(
              streak == null ? 'Best —' : 'Best ${streak.best}',
              style: const TextStyle(color: Color(0xFFA69AA9)),
            ),
          ],
        );
      },
    );
  }
}

class FvProfileStoryTile extends StatelessWidget {
  const FvProfileStoryTile({
    required this.stories,
    required this.isMine,
    required this.onTap,
    super.key,
  });

  final List<FvCreatorStory> stories;
  final bool isMine;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now().toUtc();
    final active = stories.where((story) {
      final expires = story.expiresAt;
      return expires != null && expires.isAfter(now);
    }).toList();
    final latest = active.isEmpty ? null : active.last;
    final label = latest == null
        ? (isMine ? 'Add story' : 'No active stories')
        : '${active.length} active';
    return Align(
      alignment: Alignment.centerLeft,
      child: SizedBox(
        width: 112,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Stories',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            AspectRatio(
              aspectRatio: 9 / 16,
              child: Material(
                color: const Color(0xFF191122),
                borderRadius: BorderRadius.circular(12),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: latest == null && !isMine ? null : onTap,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (latest != null && !latest.isVideo)
                        Image.network(
                          latest.mediaUrl,
                          fit: BoxFit.cover,
                          cacheWidth: 320,
                          errorBuilder: (_, __, ___) =>
                              const Icon(Icons.photo_outlined),
                        )
                      else if (latest != null)
                        const FvProfilePatchIcon(
                          FvProfilePatchGlyph.play,
                          color: Color(0xFFB789FF),
                        )
                      else
                        Icon(
                          isMine
                              ? Icons.add_circle_outline_rounded
                              : Icons.auto_stories_outlined,
                          color: const Color(0xFFB789FF),
                        ),
                      Align(
                        alignment: Alignment.bottomCenter,
                        child: ColoredBox(
                          color: const Color(0xD9191122),
                          child: Padding(
                            padding: const EdgeInsets.all(6),
                            child: Text(
                              label,
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontSize: 11),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class FvPublicProfileStories extends StatefulWidget {
  const FvPublicProfileStories({
    required this.userId,
    required this.viewerId,
    super.key,
  });

  final String userId;
  final String viewerId;

  @override
  State<FvPublicProfileStories> createState() => _FvPublicProfileStoriesState();
}

class _FvPublicProfileStoriesState extends State<FvPublicProfileStories> {
  late Future<List<FvCreatorStory>> _stories;

  @override
  void initState() {
    super.initState();
    _stories = _load();
  }

  Future<List<FvCreatorStory>> _load() async {
    final backend = SupabaseFameverseStoryBackend(Supabase.instance.client);
    final stories = await backend.listActiveStories();
    final now = DateTime.now().toUtc();
    return stories.where((story) {
      return story.creatorUserId == widget.userId &&
          story.expiresAt?.isAfter(now) == true;
    }).toList();
  }

  Future<void> _open(List<FvCreatorStory> stories) async {
    final now = DateTime.now().toUtc();
    final active = stories.where((story) {
      return story.expiresAt?.isAfter(now) == true;
    }).toList();
    if (active.isEmpty) {
      setState(() => _stories = _load());
      return;
    }
    final backend = SupabaseFameverseStoryBackend(Supabase.instance.client);
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (context) => FvStoryViewer(
          backend: backend,
          stories: active,
          viewerUserId: widget.viewerId,
        ),
      ),
    );
    if (mounted) setState(() => _stories = _load());
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<FvCreatorStory>>(
      future: _stories,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Text('Loading Stories…');
        }
        if (snapshot.hasError) {
          return TextButton(
            onPressed: () => setState(() => _stories = _load()),
            child: const Text('Stories unavailable · Retry'),
          );
        }
        final stories = snapshot.data ?? const <FvCreatorStory>[];
        return FvProfileStoryTile(
          stories: stories,
          isMine: false,
          onTap: stories.isEmpty ? null : () => _open(stories),
        );
      },
    );
  }
}
