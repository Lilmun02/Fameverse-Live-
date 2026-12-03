import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fameverse_backend.dart';
import 'profile_recognition_badges.dart';
import 'account_security_screen.dart';
import '../../data/fv_live_preferences_repository.dart';
import 'live_preferences_screen.dart';
import 'notification_settings_screen.dart';
import '../../data/fameverse_beta_backend.dart';
import 'fame_coin_store_screen.dart';
import 'fv_running_patch_title.dart';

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
  final Future<void> Function() onSignOut;

  int get _friends =>
      network.followingIds.intersection(network.followerIds).length;

  String get _publicBio {
    final value = profile.bio.trim();
    final normalized = value.toLowerCase();
    if (normalized == 'admin - owner' || normalized == 'admin-owner') return '';
    return value;
  }

  void _openSettings(BuildContext context) {
    Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (context) => _Build23SettingsScreen(
          profile: profile,
          accountId: identity.id,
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
              if (onOpenInbox != null)
                IconButton(
                  key: const Key('profile-inbox-button'),
                  tooltip: 'Inbox',
                  onPressed: onOpenInbox,
                  icon: const Icon(Icons.mail_outline_rounded),
                ),
              IconButton(
                key: const Key('profile-settings-button'),
                onPressed: () => _openSettings(context),
                icon: const Icon(Icons.settings_rounded),
              ),
            ],
          ),
          const SizedBox(height: 18),
          _PremiumHero(profile: profile, isOwner: isOwner),
          const SizedBox(height: 18),
          ProfileRecognitionBadges(
            userId: profile.id,
            headerBuilder: (appreciation) => Column(
              mainAxisSize: MainAxisSize.min,
              children: [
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
                    if (appreciation != null) appreciation,
                    _Build23VerificationBadge(
                      userId: profile.id,
                      isOwner: isOwner,
                    ),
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
              ],
            ),
          ),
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
            friends: _friends,
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              key: const Key('edit-profile-button'),
              onPressed: onEdit,
              icon: const Icon(Icons.edit_rounded, size: 18),
              label: const Text('Edit profile'),
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(50),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PremiumHero extends StatelessWidget {
  const _PremiumHero({required this.profile, required this.isOwner});

  final FvProfile profile;
  final bool isOwner;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 182,
      child: Stack(
        alignment: Alignment.bottomCenter,
        children: [
          Positioned(
            left: 0,
            right: 0,
            top: 0,
            bottom: 54,
            child: Container(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(26),
                border: Border.all(
                  color: isOwner
                      ? const Color(0xFFB98543)
                      : const Color(0xFF6E348A),
                  width: 1.2,
                ),
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: isOwner
                      ? const [
                          Color(0xFF4B2B16),
                          Color(0xFF251426),
                          Color(0xFF0B080E),
                        ]
                      : const [
                          Color(0xFF321342),
                          Color(0xFF1A0D22),
                          Color(0xFF0B080E),
                        ],
                ),
              ),
              child: Padding(
                padding: const EdgeInsets.all(17),
                child: Align(
                  alignment: Alignment.topLeft,
                  child: Text(
                    isOwner ? 'OWNER PREMIUM PROFILE' : 'YOUR FAMEVERSE',
                    style: TextStyle(
                      color: isOwner
                          ? const Color(0xFFFFD99A)
                          : const Color(0xFFBFA5CB),
                      fontSize: 9,
                      fontWeight: FontWeight.w900,
                      letterSpacing: 1.6,
                    ),
                  ),
                ),
              ),
            ),
          ),
          Stack(
            clipBehavior: Clip.none,
            children: [
              Container(
                width: 118,
                height: 118,
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: Colors.black,
                  border: Border.all(
                    color: isOwner
                        ? const Color(0xFFFFC96C)
                        : const Color(0xFFB45FFF),
                    width: 3,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: isOwner
                          ? const Color(0x66C9862F)
                          : const Color(0x665B1688),
                      blurRadius: 24,
                      spreadRadius: 2,
                    ),
                  ],
                ),
                child: ClipOval(child: _Avatar(profile: profile)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Avatar extends StatelessWidget {
  const _Avatar({required this.profile});
  final FvProfile profile;

  @override
  Widget build(BuildContext context) {
    final url = profile.avatarUrl?.trim();
    if (url != null && url.isNotEmpty) {
      return Image.network(
        url,
        fit: BoxFit.cover,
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
    required this.friends,
  });

  final int followers;
  final int following;
  final int friends;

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
            child: _Stat(value: followers, label: 'Followers'),
          ),
          const _Divider(),
          Expanded(
            child: _Stat(value: following, label: 'Following'),
          ),
          const _Divider(),
          Expanded(
            child: _Stat(value: friends, label: 'Friends'),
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
  const _Stat({required this.value, required this.label});
  final int value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Column(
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
    );
  }
}
