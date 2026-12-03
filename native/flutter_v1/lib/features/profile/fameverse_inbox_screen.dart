import 'dart:async';

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fv_policy_access.dart';
import '../../data/fv_system_alert_preferences_repository.dart';
import '../../data/fv_system_inbox_repository.dart';
import 'account_security_screen.dart';
import 'notification_settings_screen.dart';

/// System activity inbox for public updates and verified account milestones.
/// Direct messaging and read receipts are outside this inbox.
class FameverseInboxScreen extends StatefulWidget {
  const FameverseInboxScreen({
    required this.userId,
    this.policyAccess,
    this.onReviewPolicy,
    this.onOpenPolicies,
    this.repository,
    this.auth,
    this.alertPreferencesRepository,
    super.key,
  });

  final String userId;
  final FvPolicyAccess? policyAccess;
  final VoidCallback? onReviewPolicy;
  final VoidCallback? onOpenPolicies;
  final FvSystemInboxRepository? repository;
  final GoTrueClient? auth;
  final FvSystemAlertPreferencesRepository? alertPreferencesRepository;

  @override
  State<FameverseInboxScreen> createState() => _FameverseInboxScreenState();
}

class _FameverseInboxScreenState extends State<FameverseInboxScreen>
    with WidgetsBindingObserver {
  late FvSystemInboxRepository _repository;
  GoTrueClient? _auth;
  StreamSubscription<AuthState>? _authSubscription;
  bool _sessionCurrent = false;
  List<FvSystemNotice> _notices = const [];
  String? _error;
  bool _loading = true;
  bool _wasBackgrounded = false;
  int _generation = 0;

  bool get _ownsSession {
    final auth = _auth;
    return auth == null ||
        currentAccountSecurityUser(auth, widget.userId) != null;
  }

  void _bindAccount() {
    unawaited(_authSubscription?.cancel());
    final SupabaseClient? client = widget.repository == null
        ? Supabase.instance.client
        : null;
    _repository = widget.repository ?? SupabaseFvSystemInboxRepository(client!);
    _auth = widget.auth ?? client?.auth;
    _sessionCurrent = _ownsSession;
    _authSubscription = _auth?.onAuthStateChange.listen(
      (_) => _syncSession(),
      onError: (Object _) => _syncSession(),
    );
  }

  void _syncSession() {
    final current = _ownsSession;
    if (!mounted || current == _sessionCurrent) return;
    _sessionCurrent = current;
    if (current) {
      unawaited(_load());
    } else {
      _generation++;
      setState(() {
        _notices = const [];
        _error = null;
        _loading = false;
      });
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _bindAccount();
    unawaited(_load());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.hidden ||
        state == AppLifecycleState.paused) {
      _wasBackgrounded = true;
      return;
    }
    if (state != AppLifecycleState.resumed || !_wasBackgrounded) return;
    _wasBackgrounded = false;
    if (!mounted ||
        !_ownsSession ||
        ModalRoute.of(context)?.isCurrent != true) {
      return;
    }
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant FameverseInboxScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId ||
        oldWidget.repository != widget.repository ||
        oldWidget.auth != widget.auth) {
      _generation++;
      _bindAccount();
      _notices = const [];
      _error = null;
      _loading = true;
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    if (!_ownsSession) return;
    final generation = ++_generation;
    if (mounted) {
      setState(() {
        _loading = true;
        _error = null;
        _notices = const [];
      });
    }
    try {
      final notices = await _repository.loadForUser(widget.userId);
      if (!mounted || !_ownsSession || generation != _generation) return;
      setState(() {
        _notices = notices;
        _loading = false;
      });
    } catch (_) {
      if (!mounted || !_ownsSession || generation != _generation) return;
      setState(() {
        _notices = const [];
        _loading = false;
        _error = 'System updates are temporarily unavailable.';
      });
    }
  }

  FvPolicyAccess? get _verifiedPolicy {
    final access = widget.policyAccess;
    if (access == null ||
        !access.verifiedForAccount ||
        access.accountId != widget.userId) {
      return null;
    }
    return access;
  }

  void _openAlertSettings() {
    if (!_ownsSession) return;
    Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => NotificationSettingsScreen(
          accountId: widget.userId,
          repository: widget.alertPreferencesRepository,
        ),
      ),
    );
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _generation++;
    unawaited(_authSubscription?.cancel());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!_ownsSession) {
      return Scaffold(
        key: const Key('fameverse-native-inbox'),
        appBar: AppBar(title: const Text('Inbox')),
        body: const SafeArea(
          child: Padding(
            padding: EdgeInsets.all(18),
            child: Text('This session is unavailable. Reopen Inbox.'),
          ),
        ),
      );
    }
    final policy = _verifiedPolicy;
    final policyPending = policy?.decision == FvPolicyDecision.unsigned;
    final policyLimited =
        policy?.decision == FvPolicyDecision.declined ||
        (policy?.requiresSupport ?? false);
    return Scaffold(
      key: const Key('fameverse-native-inbox'),
      backgroundColor: const Color(0xFF100D16),
      appBar: AppBar(
        title: const Text('Inbox'),
        backgroundColor: const Color(0xFF100D16),
        actions: [
          IconButton(
            tooltip: 'Refresh inbox',
            onPressed: _loading ? null : () => unawaited(_load()),
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 24),
          children: [
            // Retain the release's tree-shaken glyph until the next binary.
            // Offstage keeps it out of layout, painting and accessibility.
            const Offstage(child: Icon(Icons.chat_bubble_outline_rounded)),
            const Text(
              'SAFETY & POLICY',
              style: TextStyle(
                color: Color(0xFFC792F8),
                fontWeight: FontWeight.w900,
                letterSpacing: 1.5,
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 10),
            if (policyPending || policyLimited) ...[
              Card(
                color: const Color(0xFF2B1B39),
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        policyLimited
                            ? 'Policy access restricted'
                            : 'Policy response needed',
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        policyLimited
                            ? 'Your account has limited feature access. '
                                  'Review the agreement or contact support.'
                            : 'Review the current Fameverse agreement. '
                                  'Your access depends on the server policy.',
                        style: const TextStyle(color: Color(0xFFE4D9EB)),
                      ),
                      if (widget.onReviewPolicy != null) ...[
                        const SizedBox(height: 8),
                        TextButton(
                          key: const Key('inbox-policy-review'),
                          onPressed: widget.onReviewPolicy,
                          child: const Text('Review agreement'),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),
            ],
            if (widget.onOpenPolicies != null)
              TextButton.icon(
                onPressed: widget.onOpenPolicies,
                icon: const Icon(Icons.policy_outlined),
                label: const Text('Read Fameverse policies'),
              ),
            const SizedBox(height: 20),
            const Text(
              'SYSTEM NOTIFICATIONS',
              style: TextStyle(
                color: Color(0xFFC792F8),
                fontWeight: FontWeight.w900,
                letterSpacing: 1.5,
                fontSize: 12,
              ),
            ),
            TextButton(
              key: const Key('inbox-system-alert-settings'),
              onPressed: _openAlertSettings,
              child: const Text('Manage system alerts'),
            ),
            const SizedBox(height: 10),
            if (_loading)
              const LinearProgressIndicator(key: Key('inbox-loading-indicator'))
            else if (_error != null)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(_error!, key: const Key('inbox-error')),
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: () => unawaited(_load()),
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                ),
              )
            else if (_notices.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 18),
                child: Text(
                  'No published system updates right now.',
                  key: Key('inbox-empty-state'),
                  style: TextStyle(color: Color(0xFFC6B7D0)),
                ),
              )
            else
              ..._notices.map(
                (notice) => Card(
                  key: ValueKey('inbox-notice-${notice.id}'),
                  color: const Color(0xFF221B2C),
                  child: Padding(
                    padding: const EdgeInsets.all(15),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          notice.title,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                        if (notice.summary.isNotEmpty) ...[
                          const SizedBox(height: 7),
                          Text(
                            notice.summary,
                            style: const TextStyle(color: Color(0xFFE0D4E7)),
                          ),
                        ],
                        if (notice.versionLabel != null) ...[
                          const SizedBox(height: 7),
                          Text(
                            notice.versionLabel!,
                            style: const TextStyle(
                              color: Color(0xFFBD93D8),
                              fontSize: 11,
                            ),
                          ),
                        ],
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
