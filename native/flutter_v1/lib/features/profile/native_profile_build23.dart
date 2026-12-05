import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fameverse_backend.dart';
import 'profile_recognition_badges.dart';
import 'fameverse_public_profile_screen.dart';
import '../../data/fameverse_beta_backend.dart';
import 'fame_coin_store_screen.dart';
import 'fv_running_patch_title.dart';
import 'fv_profile_activity.dart';
import 'fv_profile_highlights.dart';
import '../../data/fameverse_story_backend.dart';

part 'native_profile_settings_part.dart';
part 'native_profile_widgets_part.dart';

class NativeProfileBuild23Screen extends StatelessWidget {
  const NativeProfileBuild23Screen({
    required this.profile,
    required this.identity,
    required this.network,
    required this.isOwner,
    required this.betaStatus,
    required this.avatarBusy,
    required this.onChangePhoto,
    required this.onEdit,
    required this.onCreatorStudio,
    required this.onFirstVerse,
    required this.onPolicies,
    this.onOpenInbox,
    this.onStream,
    this.onOpenStories,
    this.avatarPreview,
    this.stories = const [],
    required this.onSignOut,
    super.key,
  });

  final FvProfile profile;
  final FvIdentity identity;
  final FvFollowNetwork network;
  final bool isOwner;
  final FvBetaProgramStatus betaStatus;
  final bool avatarBusy;
  final VoidCallback onChangePhoto;
  final VoidCallback onEdit;
  final VoidCallback onCreatorStudio;
  final VoidCallback? onFirstVerse;
  final VoidCallback onPolicies;
  final VoidCallback? onOpenInbox;
  final VoidCallback? onStream;
  final VoidCallback? onOpenStories;
  final Uint8List? avatarPreview;
  final List<FvCreatorStory> stories;
  final Future<void> Function() onSignOut;

  String get _publicBio {
    final value = profile.bio.trim();
    final normalized = value.toLowerCase();
    if (normalized == 'admin - owner' || normalized == 'admin-owner') return '';
    return value;
  }

  void _showConnections(
    BuildContext context,
    String title,
    List<FvProfile> users,
  ) {
    final navigator = Navigator.of(context);
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF17101F),
      isScrollControlled: true,
      builder: (sheetContext) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(sheetContext).height * .65,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.all(18),
                child: Text(
                  title,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              Expanded(
                child: users.isEmpty
                    ? const Center(child: Text('No accounts to show yet.'))
                    : ListView.separated(
                        itemCount: users.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (context, index) {
                          final user = users[index];
                          final avatar = user.avatarUrl?.trim();
                          return ListTile(
                            leading: CircleAvatar(
                              backgroundColor: const Color(0xFF3A2148),
                              foregroundImage: avatar == null || avatar.isEmpty
                                  ? null
                                  : NetworkImage(avatar),
                              child: Text(user.initial),
                            ),
                            title: Text(user.displayName),
                            subtitle: Text(user.handle),
                            onTap: () {
                              Navigator.of(sheetContext).pop();
                              navigator.push<void>(
                                MaterialPageRoute(
                                  builder: (_) => FameversePublicProfileScreen(
                                    viewerUserId: identity.id,
                                    targetUserId: user.id,
                                    initialProfile: user,
                                  ),
                                ),
                              );
                            },
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _openSettings(BuildContext context) {
    Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (context) => _Build23SettingsScreen(
          profile: profile,
          isOwner: isOwner,
          betaStatus: betaStatus,
          onEdit: onEdit,
          onCreatorStudio: onCreatorStudio,
          onFirstVerse: onFirstVerse,
          onPolicies: onPolicies,
          onSignOut: onSignOut,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: ListView(
        key: const Key('build23-profile-screen'),
        padding: const EdgeInsets.fromLTRB(18, 14, 18, 116),
        children: [
          Row(
            children: [
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'FAMEVERSE',
                      style: TextStyle(
                        color: Color(0xFFC982FF),
                        fontSize: 10,
                        fontWeight: FontWeight.w900,
                        letterSpacing: 2,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      'Profile',
                      style: TextStyle(
                        fontSize: 28,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                key: const Key('profile-settings-button'),
                onPressed: () => _openSettings(context),
                icon: const Icon(Icons.settings_rounded),
              ),
            ],
          ),
          const SizedBox(height: 18),
          _PremiumHero(
            profile: profile,
            isOwner: isOwner,
            avatarBusy: avatarBusy,
            onChangePhoto: onChangePhoto,
            avatarPreview: avatarPreview,
          ),
          const SizedBox(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Flexible(
                child: Text(
                  profile.displayName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 29,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              _Build23VerificationBadge(userId: profile.id, isOwner: isOwner),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            profile.handle,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: Color(0xFFA69AA9),
              fontWeight: FontWeight.w700,
            ),
          ),
          ProfileRecognitionBadges(userId: profile.id),
          if (isOwner) ...[
            const SizedBox(height: 8),
            const Text(
              'FAMEVERSE OWNER • PREMIUM',
              key: Key('owner-premium-profile-label'),
              textAlign: TextAlign.center,
              style: TextStyle(
                color: Color(0xFFFFD695),
                fontSize: 10,
                fontWeight: FontWeight.w900,
                letterSpacing: 1.3,
              ),
            ),
          ],
          const SizedBox(height: 13),
          Text(
            _publicBio.isEmpty
                ? 'Add a bio and tell Fameverse who you are.'
                : _publicBio,
            textAlign: TextAlign.center,
            maxLines: 4,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: _publicBio.isEmpty
                  ? const Color(0xFF7A707E)
                  : const Color(0xFFE8DFEA),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 22),
          _Stats(
            followers: network.followers.length,
            following: network.following.length,
            onFollowers: () =>
                _showConnections(context, 'Followers', network.followers),
            onFollowing: () =>
                _showConnections(context, 'Following', network.following),
          ),
          const SizedBox(height: 14),
          FvProfileStreak(userId: profile.id),
          const SizedBox(height: 14),
          Row(
            children: [
              if (onStream != null)
                Expanded(
                  child: FilledButton.icon(
                    key: const Key('profile-stream-button'),
                    onPressed: onStream,
                    icon: const Icon(Icons.videocam_outlined),
                    label: const Text('Stream'),
                  ),
                ),
              if (onStream != null && onOpenInbox != null)
                const SizedBox(width: 10),
              if (onOpenInbox != null)
                Expanded(
                  child: OutlinedButton.icon(
                    key: const Key('profile-inbox-button'),
                    onPressed: onOpenInbox,
                    icon: const Icon(Icons.mail_outline_rounded),
                    label: const Text('Inbox'),
                  ),
                ),
            ],
          ),
          if (onOpenStories != null) ...[
            const SizedBox(height: 18),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: FvProfileStoryTile(
                    key: const Key('profile-stories-button'),
                    stories: stories
                        .where((story) => story.creatorUserId == profile.id)
                        .toList(),
                    isMine: true,
                    onTap: onOpenStories,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FvProfileHighlights(
                    key: ValueKey(profile.id),
                    userId: profile.id,
                    viewerId: identity.id,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _PremiumHero extends StatelessWidget {
  const _PremiumHero({
    required this.profile,
    required this.isOwner,
    required this.avatarBusy,
    required this.onChangePhoto,
    this.avatarPreview,
  });

  final FvProfile profile;
  final bool isOwner;
  final bool avatarBusy;
  final VoidCallback onChangePhoto;
  final Uint8List? avatarPreview;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Semantics(
            label: isOwner ? 'OWNER PREMIUM PROFILE' : 'Profile photo',
            child: Container(
              width: 100,
              height: 100,
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.black,
                border: Border.all(
                  color: isOwner
                      ? const Color(0xFFFFC96C)
                      : const Color(0xFFB45FFF),
                  width: 2,
                ),
              ),
              child: ClipOval(
                child: _Avatar(profile: profile, preview: avatarPreview),
              ),
            ),
          ),
          Positioned(
            right: -4,
            bottom: -2,
            child: IconButton.filledTonal(
              key: const Key('profile-photo-pencil'),
              tooltip: 'Change profile photo',
              onPressed: avatarBusy ? null : onChangePhoto,
              icon: avatarBusy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.edit_rounded, size: 17),
            ),
          ),
        ],
      ),
    );
  }
}

class _Avatar extends StatelessWidget {
  const _Avatar({required this.profile, this.preview});
  final FvProfile profile;
  final Uint8List? preview;

  @override
  Widget build(BuildContext context) {
    final pending = preview;
    if (pending != null) {
      return Image.memory(
        pending,
        key: const Key('profile-local-photo-preview'),
        fit: BoxFit.cover,
        cacheWidth: 400,
        errorBuilder: (_, __, ___) => _Fallback(initial: profile.initial),
      );
    }
    final url = profile.avatarUrl?.trim();
    if (url != null && url.isNotEmpty) {
      return Image.network(
        url,
        key: ValueKey(url),
        fit: BoxFit.cover,
        cacheWidth: 400,
        errorBuilder: (_, __, ___) => _Fallback(initial: profile.initial),
      );
    }
    return _Fallback(initial: profile.initial);
  }
}

class _Fallback extends StatelessWidget {
  const _Fallback({required this.initial});
  final String initial;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: const Color(0xFF352044),
      child: Center(
        child: Text(
          initial,
          style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900),
        ),
      ),
    );
  }
}

class _Stats extends StatelessWidget {
  const _Stats({
    required this.followers,
    required this.following,
    required this.onFollowers,
    required this.onFollowing,
  });

  final int followers;
  final int following;
  final VoidCallback onFollowers;
  final VoidCallback onFollowing;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 15),
      decoration: const BoxDecoration(
        border: Border(
          top: BorderSide(color: Color(0xFF2B202F)),
          bottom: BorderSide(color: Color(0xFF2B202F)),
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: _Stat(
              value: following,
              label: 'Following',
              onTap: onFollowing,
            ),
          ),
          const _Divider(),
          Expanded(
            child: _Stat(
              value: followers,
              label: 'Followers',
              onTap: onFollowers,
            ),
          ),
        ],
      ),
    );
  }
}

class _Divider extends StatelessWidget {
  const _Divider();
  @override
  Widget build(BuildContext context) {
    return const SizedBox(
      width: 1,
      height: 34,
      child: ColoredBox(color: Color(0xFF2C2230)),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label, required this.onTap});

  final int value;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      key: Key('build23-profile-stat-${label.toLowerCase()}'),
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Column(
        children: [
          Text(
            '$value',
            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 3),
          Text(
            label,
            style: const TextStyle(
              color: Color(0xFF9D929F),
              fontSize: 11,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}
