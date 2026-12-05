import 'dart:math';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'fameverse_story_backend.dart';

class FvHighlight {
  const FvHighlight({
    required this.id,
    required this.ownerId,
    required this.path,
    required this.isVideo,
    required this.caption,
  });

  final String id;
  final String ownerId;
  final String path;
  final bool isVideo;
  final String caption;

  factory FvHighlight.fromRow(Map<String, dynamic> row) {
    return FvHighlight(
      id: row['id'] as String,
      ownerId: row['owner_user_id'] as String,
      path: row['media_path'] as String,
      isVideo: row['media_type'] == 'video',
      caption: row['caption'] as String,
    );
  }
}

class FvHighlightBackend {
  FvHighlightBackend(this.client);

  final SupabaseClient client;
  static const table = 'creator_profile_highlights';
  static const bucket = 'fameverse-highlights';

  void _requireOwner(String ownerId) {
    if (client.auth.currentUser?.id != ownerId) {
      throw StateError('Highlight requires the signed-in owner.');
    }
  }

  Future<List<FvHighlight>> list(String ownerId) async {
    final rows = await client
        .from(table)
        .select('id, owner_user_id, media_path, media_type, caption')
        .eq('owner_user_id', ownerId)
        .order('created_at', ascending: false);
    return rows.map(FvHighlight.fromRow).toList();
  }

  Future<List<FvCreatorStory>> eligibleStories(String ownerId) async {
    _requireOwner(ownerId);
    final stories = await SupabaseFameverseStoryBackend(
      client,
    ).listActiveStories();
    _requireOwner(ownerId);
    final now = DateTime.now().toUtc();
    return stories.where((story) {
      return story.creatorUserId == ownerId &&
          story.isMine &&
          story.expiresAt?.isAfter(now) == true;
    }).toList();
  }

  Future<void> save(String ownerId, FvCreatorStory story) async {
    _requireOwner(ownerId);
    if (!story.isMine ||
        story.creatorUserId != ownerId ||
        story.expiresAt?.isAfter(DateTime.now().toUtc()) != true) {
      throw StateError('Choose your own active Story.');
    }
    final extension = story.mediaPath.split('.').last.toLowerCase();
    if (!{'jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov'}.contains(extension)) {
      throw StateError('Unsupported Story media.');
    }
    final nonce = Random.secure().nextInt(1 << 32);
    final stamp = DateTime.now().microsecondsSinceEpoch;
    final path = '$ownerId/highlights/$stamp-$nonce.$extension';
    await client.storage
        .from(SupabaseFameverseStoryBackend.bucketName)
        .copy(story.mediaPath, path, destinationBucket: bucket);
    _requireOwner(ownerId);
    // Do not delete a copied object after an ambiguous network failure:
    // the database insert could have committed before its response was lost.
    await client.from(table).insert({
      'owner_user_id': ownerId,
      'source_story_id': story.id,
      'media_type': story.mediaType,
      'media_path': path,
      'caption': story.caption,
    });
  }

  Future<String> mediaUrl(FvHighlight item) {
    return client.storage.from(bucket).createSignedUrl(item.path, 300);
  }

  Future<void> remove(FvHighlight item) async {
    _requireOwner(item.ownerId);
    final rows = await client
        .from(table)
        .delete()
        .eq('id', item.id)
        .eq('owner_user_id', item.ownerId)
        .select('id');
    if (rows.isEmpty) throw StateError('Highlight was not removed.');
    _requireOwner(item.ownerId);
    // The private copy is no longer readable by other signed-in users once
    // its published row disappears; a previously signed URL expires shortly.
    await client.storage.from(bucket).remove([item.path]);
  }
}
