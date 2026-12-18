import 'package:app_settings/app_settings.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

enum SettingsTopic { security, privacy, live, help }

void _notice(BuildContext context, String text) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
}

Future<void> openDeviceControls(
  BuildContext context, {
  bool notifications = false,
}) async {
  try {
    await AppSettings.openAppSettings(
      type: notifications
          ? AppSettingsType.notification
          : AppSettingsType.settings,
    );
  } catch (_) {
    if (!context.mounted) return;
    _notice(context, 'Open your phone’s Settings and select Fameverse.');
  }
}

Future<void> _endOtherSessions(BuildContext context, String userId) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: const Text('Sign out other devices?'),
      content: const Text(
        'You’ll stay signed in here. Other devices may remain connected '
        'until their current access expires.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialog, false),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(dialog, true),
          child: const Text('Sign out others'),
        ),
      ],
    ),
  );
  if (!context.mounted || confirmed != true) return;
  try {
    final auth = Supabase.instance.client.auth;
    if (auth.currentUser?.id != userId) {
      _notice(context, 'Reopen Settings for your current account.');
      return;
    }
    await auth.signOut(scope: SignOutScope.others);
    if (context.mounted) _notice(context, 'Other sessions revoked.');
  } catch (_) {
    if (context.mounted) _notice(context, 'Could not revoke other sessions.');
  }
}

Future<void> _copyReport(BuildContext context) async {
  try {
    await Clipboard.setData(
      const ClipboardData(
        text: 'Fameverse beta report\nDevice and OS: \nApp build: '
            '\nSteps: \nExpected: \nWhat happened: ',
      ),
    );
    if (context.mounted) _notice(context, 'Report template copied.');
  } catch (_) {
    if (context.mounted) _notice(context, 'Could not copy the template.');
  }
}

Future<void> showSettingsTopic(
  BuildContext context,
  SettingsTopic topic, {
  required String userId,
  required VoidCallback onPolicies,
}) async {
  final title = switch (topic) {
    SettingsTopic.security => 'Account & security',
    SettingsTopic.privacy => 'Privacy',
    SettingsTopic.live => 'Live preferences',
    SettingsTopic.help => 'Help & support',
  };
  final action = await showModalBottomSheet<VoidCallback>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (sheet) {
      Widget link(String text, IconData icon, VoidCallback run) => ListTile(
        leading: Icon(icon),
        title: Text(text),
        onTap: () => Navigator.pop(sheet, run),
      );

      final permissions = link(
        'Open app permissions',
        Icons.settings_outlined,
        () => openDeviceControls(context),
      );
      return SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: Theme.of(sheet).textTheme.headlineSmall),
              const SizedBox(height: 16),
              if (topic == SettingsTopic.security) ...[
                const Text('Lost a device or signed in on a shared phone?'),
                link(
                  'Sign out other devices',
                  Icons.phonelink_erase_rounded,
                  () => _endOtherSessions(context, userId),
                ),
              ],
              if (topic == SettingsTopic.privacy) ...[
                const Text('Review access to your photos, camera and microphone.'),
                permissions,
                link('Read privacy policy and terms', Icons.policy, onPolicies),
              ],
              if (topic == SettingsTopic.live) ...[
                const Text(
                  'To broadcast, allow Camera and Microphone in your phone’s '
                  'app settings. On Android, select Permissions first. '
                  'Changing access during a live can interrupt your stream.',
                ),
                permissions,
              ],
              if (topic == SettingsTopic.help) ...[
                const ExpansionTile(
                  title: Text('My balance is unavailable'),
                  children: [
                    Text(
                      'Check your connection and tap Retry balance or Retry '
                      'earnings. An unavailable balance does not mean zero. '
                      'Avoid repeating a purchase while checking a receipt.',
                    ),
                  ],
                ),
                const ExpansionTile(
                  title: Text('My camera or microphone is off'),
                  children: [
                    Text(
                      'Open Live preferences to check permissions. Close other '
                      'camera apps and reopen the preview before going live.',
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                const Text(
                  'Paste the template into your beta feedback. Leave out '
                  'passwords, payment details and verification codes.',
                ),
                link(
                  'Copy report template',
                  Icons.copy_rounded,
                  () => _copyReport(context),
                ),
              ],
            ],
          ),
        ),
      );
    },
  );
  if (context.mounted) action?.call();
}
