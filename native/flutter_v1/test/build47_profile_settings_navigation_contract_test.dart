import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'profile_source.dart';

void main() {
  test('Main profile keeps wallet and Studio inside Settings only', () {
    final source = readProfileSource();
    final profileEnd = source.indexOf('class _PremiumHero');
    final profileSurface = source.substring(0, profileEnd);

    expect(profileSurface, isNot(contains('_WalletCard(userId:')));
    expect(profileSurface, isNot(contains('open-creator-studio')));
    expect(profileSurface, isNot(contains('onPressed: onCreatorStudio')));
    expect(profileSurface, contains("Key('profile-settings-button')"));
    expect(profileSurface, isNot(contains("Key('edit-profile-button')")));
    expect(profileSurface, contains("Key('profile-stream-button')"));
    expect(profileSurface, contains("Key('profile-inbox-button')"));
    expect(profileSurface, contains("Key('profile-stories-button')"));
  });

  test('Settings routes working actions and searches their labels', () {
    final source = readProfileSource();
    expect(source, contains("Key('settings-search-field')"));
    expect(source, contains("_section('ACCOUNT', ["));
    expect(source, contains("_section('CREATOR & WALLET', ["));
    expect(source, contains("_WalletCard(userId: profile.id)"));
    expect(source, contains("onTap: widget.onCreatorStudio"));
    expect(source, contains("onTap: widget.onEdit"));
    final settings = File(
      'lib/features/profile/native_profile_settings_part.dart',
    ).readAsStringSync();
    final account = settings.split("_section('ACCOUNT'").last
        .split("_section('PREFERENCES'").first;
    expect(account, contains('SettingsTopic.privacy'));
    expect(account.toLowerCase(), isNot(contains('policy')));
    expect('widget.onPolicies'.allMatches(settings), hasLength(1));
    final legal = settings.split("label: 'Safety & legal'").last;
    expect(legal, contains('Privacy Policy'));
    expect(legal, contains('onTap: widget.onPolicies'));
    expect(source, contains("_FirstVerseSettingsCard("));
    expect(source, isNot(contains('Coming soon ·')));
    expect(source, isNot(contains('SettingsTopic.security')));
    expect(source, isNot(contains('Manage signed-in devices')));
    expect(source, contains('onTap: _signOut'));
    for (final topic in ['privacy', 'live', 'help']) {
      expect(source, contains('_openTopic(SettingsTopic.$topic)'));
    }
    expect(source, contains('openDeviceControls(context, notifications: true)'));
  });

  test('Profile pencil changes the photo; text editing stays in Settings', () {
    final profile = readProfileSource();
    final editor = File(
      'lib/features/profile/fameverse_edit_profile_screen.dart',
    ).readAsStringSync();
    expect(
      profile.substring(
        profile.indexOf('class _PremiumHero'),
        profile.indexOf('class _Avatar'),
      ),
      contains('onPressed: avatarBusy ? null : onChangePhoto'),
    );
    expect(profile, contains("Key('profile-photo-pencil')"));
    expect(editor, contains("Key('edit-profile-change-photo')"));
  });
}
