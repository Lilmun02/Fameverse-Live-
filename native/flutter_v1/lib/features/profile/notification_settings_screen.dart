import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fv_system_alert_preferences_repository.dart';
import 'account_security_screen.dart';

class NotificationSettingsScreen extends StatefulWidget {
  const NotificationSettingsScreen({
    required this.accountId,
    this.repository,
    super.key,
  });

  final String accountId;
  final FvSystemAlertPreferencesRepository? repository;

  @override
  State<NotificationSettingsScreen> createState() =>
      _NotificationSettingsScreenState();
}

class _NotificationSettingsScreenState
    extends State<NotificationSettingsScreen> {
  late final _client = Supabase.instance.client;
  late final _repository =
      widget.repository ?? SupabaseFvSystemAlertPreferencesRepository(_client);
  bool? _optedIn;
  bool _busy = false;
  String? _error;

  bool get _sameAccount =>
      currentAccountSecurityUser(_client.auth, widget.accountId) != null;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _run(Future<bool> Function() action, String error) async {
    if (_busy || !_sameAccount) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final saved = await action();
      if (mounted && _sameAccount) setState(() => _optedIn = saved);
    } catch (_) {
      if (mounted && _sameAccount) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _load() => _run(
    () => _repository.load(widget.accountId),
    'Could not load your system alert preference.',
  );

  Future<void> _toggle(bool optedIn) => _run(
    () => _repository.setOptedIn(widget.accountId, optedIn),
    'Could not save your system alert preference. Try again.',
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    key: const Key('build48-notification-settings-screen'),
    appBar: AppBar(title: const Text('Notifications')),
    body: SafeArea(
      child: StreamBuilder<AuthState>(
        stream: _client.auth.onAuthStateChange,
        builder: (context, snapshot) {
          if (snapshot.hasError || !_sameAccount) {
            return const Padding(
              padding: EdgeInsets.all(18),
              child: Text('This session is unavailable. Reopen Settings.'),
            );
          }
          final optedIn = _optedIn;
          return ListView(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 34),
            children: [
              const Text('Optional system alerts'),
              const SizedBox(height: 8),
              const Text(
                'If you sign up, this preference is saved to your Fameverse account. '
                'Device notifications are not available yet.',
              ),
              const SizedBox(height: 8),
              const Text(
                'Mandatory policy notices remain available in your Inbox '
                'whether or not you sign up.',
              ),
              const SizedBox(height: 16),
              if (_busy) const LinearProgressIndicator(),
              if (_error != null) Text(_error!),
              if (!_busy && optedIn == null)
                TextButton(onPressed: _load, child: const Text('Try again')),
              if (optedIn != null) ...[
                Text(optedIn ? 'Signed up' : 'Not signed up'),
                FilledButton(
                  onPressed: _busy ? null : () => _toggle(!optedIn),
                  child: Text(
                    optedIn
                        ? 'Opt out of system alerts'
                        : 'Sign up for system alerts',
                  ),
                ),
              ],
            ],
          );
        },
      ),
    ),
  );
}
