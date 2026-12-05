import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:video_player/video_player.dart';

import '../../data/fameverse_story_backend.dart';
import '../../data/fv_highlight_backend.dart';
import 'fv_profile_patch_icon.dart';

class FvProfileHighlights extends StatefulWidget {
  const FvProfileHighlights({
    required this.userId,
    required this.viewerId,
    super.key,
  });

  final String userId;
  final String viewerId;

  @override
  State<FvProfileHighlights> createState() => _FvProfileHighlightsState();
}

class _FvProfileHighlightsState extends State<FvProfileHighlights> {
  FvHighlightBackend get _backend =>
      FvHighlightBackend(Supabase.instance.client);
  bool get _owner => widget.userId == widget.viewerId;
  bool _busy = false;
  late Future<List<FvHighlight>> _items;
  final Map<String, Future<String>> _mediaUrls = <String, Future<String>>{};

  @override
  void initState() {
    super.initState();
    _items = _load();
  }

  @override
  void didUpdateWidget(covariant FvProfileHighlights oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId ||
        oldWidget.viewerId != widget.viewerId) {
      _items = _load();
      _mediaUrls.clear();
    }
  }

  Future<List<FvHighlight>> _load() async {
    return _backend.list(widget.userId);
  }

  void _refresh() {
    if (!mounted) return;
    setState(() {
      _mediaUrls.clear();
      _items = _load();
    });
  }

  void _message(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  Future<void> _add() async {
    if (!_owner || _busy) return;
    setState(() => _busy = true);
    try {
      final stories = await _backend.eligibleStories(widget.userId);
      if (!mounted) return;
      if (stories.isEmpty) {
        _message('Post an active Story before adding a Highlight.');
        return;
      }
      final story = await showModalBottomSheet<FvCreatorStory>(
        context: context,
        builder: (context) => SafeArea(
          child: ListView(
            shrinkWrap: true,
            children: [
              const ListTile(title: Text('Choose an active Story')),
              for (final story in stories)
                ListTile(
                  leading: Icon(
                    story.isVideo
                        ? Icons.videocam_outlined
                        : Icons.photo_outlined,
                  ),
                  title: Text(story.caption.isEmpty ? 'Story' : story.caption),
                  onTap: () => Navigator.of(context).pop(story),
                ),
            ],
          ),
        ),
      );
      if (!mounted || story == null) return;
      await _backend.save(widget.userId, story);
      _message('Highlight saved.');
    } catch (_) {
      _message('Could not save Highlight. Check if it is already saved.');
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        _refresh();
      }
    }
  }

  Future<void> _open(FvHighlight item) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final url = await _backend.mediaUrl(item);
      if (!mounted) return;
      await Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (context) => _HighlightViewer(item: item, url: url),
        ),
      );
    } catch (_) {
      _message('Highlight unavailable.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _remove(FvHighlight item) async {
    if (!_owner || _busy) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Remove Highlight?'),
        content: const Text('Your original Story will not be changed.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await _backend.remove(item);
      _message('Highlight removed.');
    } catch (_) {
      _message('Could not confirm Highlight removal.');
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        _refresh();
      }
    }
  }

  Future<void> _choose(List<FvHighlight> items) async {
    if (_busy) return;
    if (items.isEmpty) {
      if (_owner) await _add();
      return;
    }
    final selection =
        await showModalBottomSheet<({FvHighlight? item, bool remove})>(
          context: context,
          builder: (context) => SafeArea(
            child: ListView(
              shrinkWrap: true,
              children: [
                const ListTile(title: Text('Highlights')),
                if (_owner)
                  ListTile(
                    leading: const Icon(Icons.add_rounded),
                    title: const Text('Add from Story'),
                    onTap: () =>
                        Navigator.of(context).pop((item: null, remove: false)),
                  ),
                for (final item in items)
                  ListTile(
                    leading: Icon(
                      item.isVideo
                          ? Icons.videocam_outlined
                          : Icons.photo_outlined,
                    ),
                    title: Text(
                      item.caption.isEmpty ? 'Highlight' : item.caption,
                    ),
                    onTap: () =>
                        Navigator.of(context).pop((item: item, remove: false)),
                    trailing: _owner
                        ? IconButton(
                            tooltip: 'Remove Highlight',
                            icon: const Icon(Icons.delete_outline_rounded),
                            onPressed: () => Navigator.of(
                              context,
                            ).pop((item: item, remove: true)),
                          )
                        : null,
                  ),
              ],
            ),
          ),
        );
    if (!mounted || selection == null) return;
    final item = selection.item;
    if (item == null) {
      await _add();
    } else if (selection.remove) {
      await _remove(item);
    } else {
      await _open(item);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: SizedBox(
        width: 112,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Highlights',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            FutureBuilder<List<FvHighlight>>(
              future: _items,
              builder: (context, snapshot) {
                final loading =
                    snapshot.connectionState != ConnectionState.done;
                final items = snapshot.data ?? const <FvHighlight>[];
                final unavailable = snapshot.hasError;
                final label = unavailable
                    ? 'Unavailable · Retry'
                    : loading
                    ? 'Loading…'
                    : items.isNotEmpty
                    ? '${items.length} saved'
                    : _owner
                    ? 'Add highlight'
                    : 'No highlights';
                final preview = items.isEmpty ? null : items.first;
                final previewUrl = preview == null || preview.isVideo
                    ? null
                    : _mediaUrls.putIfAbsent(
                        preview.id,
                        () => _backend.mediaUrl(preview),
                      );
                return AspectRatio(
                  aspectRatio: 9 / 16,
                  child: Material(
                    color: const Color(0xFF191122),
                    borderRadius: BorderRadius.circular(12),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      key: const Key('profile-highlights-button'),
                      onTap: _busy || loading
                          ? null
                          : unavailable
                          ? _refresh
                          : items.isNotEmpty || _owner
                          ? () => _choose(items)
                          : null,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          if (previewUrl != null)
                            FutureBuilder<String>(
                              future: previewUrl,
                              builder: (context, mediaSnapshot) {
                                if (mediaSnapshot.hasData) {
                                  return Image.network(
                                    mediaSnapshot.data!,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, __, ___) =>
                                        const ColoredBox(
                                          color: Color(0xFF24162E),
                                          child: Center(
                                            child: Icon(
                                              Icons.broken_image_outlined,
                                              color: Color(0xFFB789FF),
                                            ),
                                          ),
                                        ),
                                  );
                                }
                                return const ColoredBox(
                                  color: Color(0xFF24162E),
                                  child: Center(
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  ),
                                );
                              },
                            )
                          else
                            Center(
                              child: _busy || loading
                                  ? const CircularProgressIndicator()
                                  : preview?.isVideo == true
                                  ? const Icon(
                                      Icons.play_circle_outline_rounded,
                                      color: Color(0xFFB789FF),
                                      size: 34,
                                    )
                                  : items.isEmpty && _owner
                                  ? const Icon(
                                      Icons.add_circle_outline_rounded,
                                      color: Color(0xFFB789FF),
                                    )
                                  : FvProfilePatchIcon(
                                      items.isNotEmpty
                                          ? FvProfilePatchGlyph.bookmark
                                          : FvProfilePatchGlyph.bookmarkOutline,
                                      color: const Color(0xFFB789FF),
                                    ),
                            ),
                          if (preview != null)
                            const Positioned(
                              top: 8,
                              right: 8,
                              child: FvProfilePatchIcon(
                                FvProfilePatchGlyph.bookmark,
                                color: Colors.white,
                                size: 18,
                              ),
                            ),
                          Align(
                            alignment: Alignment.bottomCenter,
                            child: ColoredBox(
                              color: const Color(0xD9191122),
                              child: SizedBox(
                                width: double.infinity,
                                child: Padding(
                                  padding: const EdgeInsets.all(6),
                                  child: Text(
                                    label,
                                    textAlign: TextAlign.center,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _HighlightViewer extends StatefulWidget {
  const _HighlightViewer({required this.item, required this.url});

  final FvHighlight item;
  final String url;

  @override
  State<_HighlightViewer> createState() => _HighlightViewerState();
}

class _HighlightViewerState extends State<_HighlightViewer> {
  VideoPlayerController? _controller;
  Future<void>? _ready;

  @override
  void initState() {
    super.initState();
    if (widget.item.isVideo) {
      final controller = VideoPlayerController.networkUrl(
        Uri.parse(widget.url),
      );
      _controller = controller;
      _ready = controller.initialize().then((_) async {
        if (mounted) await controller.play();
      });
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(title: const Text('Highlight')),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: Center(
                child: controller == null
                    ? Image.network(
                        widget.url,
                        fit: BoxFit.contain,
                        errorBuilder: (_, __, ___) =>
                            const Text('Highlight unavailable'),
                      )
                    : FutureBuilder<void>(
                        future: _ready,
                        builder: (context, snapshot) {
                          if (snapshot.hasError) {
                            return const Text('Video unavailable');
                          }
                          if (snapshot.connectionState !=
                              ConnectionState.done) {
                            return const CircularProgressIndicator();
                          }
                          return AspectRatio(
                            aspectRatio: controller.value.aspectRatio,
                            child: VideoPlayer(controller),
                          );
                        },
                      ),
              ),
            ),
            if (widget.item.caption.isNotEmpty)
              Padding(
                padding: const EdgeInsets.all(16),
                child: Text(widget.item.caption),
              ),
          ],
        ),
      ),
    );
  }
}
