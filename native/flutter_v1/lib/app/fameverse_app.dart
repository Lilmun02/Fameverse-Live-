import 'dart:async';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../data/fameverse_backend.dart';
import '../data/fameverse_live_backend.dart';
import '../data/fv_policy_access.dart';
import '../data/fv_policy_acceptance_service.dart';
import '../data/fv_policy_refresh.dart';
import '../data/startup_update_service.dart';
import '../data/private_ota_dialog.dart';
import '../data/private_ota_service.dart';
import '../features/auth/auth_screen.dart';
import '../features/profile/fameverse_policy_consent_screen.dart';
import '../features/shell/fameverse_shell_build23.dart';

/// Build 23 native Fameverse app shell.
///
/// Regression laws:
/// - The installed Build 23 binary must route through the Build 23 shell.
/// - Active backend/app notices are shown once per published notice.
/// - A backend-notice lookup failure must never strand the app on startup.
class FameverseApp extends StatefulWidget {
  const FameverseApp({
    required this.backend,
    required this.liveBackend,
    super.key,
  });

  final FameverseBackend backend;
  final FameverseLiveBackend liveBackend;

  static const productShellKey = Key('fameverse-native-product-shell');
  static const splashKey = Key('fameverse-native-splash');
  static const updateNoticeKey = Key('fameverse-startup-update-notice');

  @override
  State<FameverseApp> createState() => _FameverseAppState();
}

class _FameverseAppState extends State<FameverseApp>
    with WidgetsBindingObserver {
  static const _lastAcknowledgedNoticeKey =
      'fameverse.last_acknowledged_update_notice_id';

  StreamSubscription<FvIdentity?>? _subscription;
  Timer? _splashTimer;
  Timer? _policyRefreshTimer;
  FvIdentity? _identity;
  FvStartupUpdateNotice? _startupNotice;
  static const _privateOtaEnabled = bool.fromEnvironment(
    'FAMEVERSE_PRIVATE_OTA',
  );
  final _navigatorKey = GlobalKey<NavigatorState>();
  bool _otaStartupComplete = !_privateOtaEnabled;
  bool _splashComplete = false;
  bool _updateCheckComplete = false;
  bool _noticeAcknowledged = false;
  bool _policyLoaded = false;
  bool _policyPromptDismissed = false;
  bool _acceptedBeforeRefreshFailure = false;
  bool _policyBusy = false;
  String? _policyError;
  FvPolicyAccess? _policyAccess;
  int _policyLoadEpoch = 0;
  int _policyRefreshRequest = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _identity = widget.backend.currentIdentity;
    _policyRefreshTimer = Timer.periodic(const Duration(minutes: 5), (_) {
      unawaited(_refreshPolicyStatus());
    });
    unawaited(_loadPolicyForIdentity(_identity));
    _subscription = widget.backend.authChanges.listen((identity) {
      if (!mounted) return;
      final changedAccount = _identity?.id != identity?.id;
      setState(() => _identity = identity);
      if (changedAccount) unawaited(_loadPolicyForIdentity(identity));
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _splashTimer != null) return;
      _splashTimer = Timer(const Duration(milliseconds: 2500), () {
        if (mounted) {
          setState(() => _splashComplete = true);
          if (_privateOtaEnabled) unawaited(_runPrivateOta());
        }
      });
    });
    unawaited(_loadStartupNotice());
  }

  Future<void> _runPrivateOta() async {
    try {
      final context = _navigatorKey.currentState?.overlay?.context;
      if (context != null && context.mounted) {
        await showPrivateOtaDialog(
          context,
          service: PrivateOtaService(),
          canUpdate: () => mounted && !_otaStartupComplete,
        );
      }
    } catch (_) {
      // OTA availability failures must never block normal startup.
    } finally {
      if (mounted) setState(() => _otaStartupComplete = true);
    }
  }

  FvPolicyAccess _unavailablePolicy(String accountId) => FvPolicyAccess(
    accountId: accountId,
    policyVersion: FvPolicyAcceptanceService.requiredPolicyVersion,
    decision: FvPolicyDecision.unavailable,
    verifiedForAccount: false,
  );

  Future<void> _loadPolicyForIdentity(FvIdentity? identity) async {
    final epoch = ++_policyLoadEpoch;
    ++_policyRefreshRequest;
    if (mounted) {
      setState(() {
        _policyLoaded = false;
        _policyAccess = null;
        _policyPromptDismissed = false;
        _acceptedBeforeRefreshFailure = false;
        _policyError = null;
      });
    }

    if (identity == null) {
      if (mounted) setState(() => _policyLoaded = true);
      return;
    }

    FvPolicyAccess? result;
    try {
      result = await FvPolicyAcceptanceService(
        Supabase.instance.client,
      ).loadCurrent();
    } catch (_) {
      // A failed backend query cannot unlock restricted features.
    }
    if (!mounted || epoch != _policyLoadEpoch || _identity?.id != identity.id) {
      return;
    }

    final access = result?.accountId == identity.id
        ? result!
        : _unavailablePolicy(identity.id);
    setState(() {
      _policyAccess = access;
      _policyLoaded = true;
      // An unavailable lookup is not evidence that consent is needed.
      // Keep basic browsing available while restricted actions fail closed.
      _policyPromptDismissed =
          !access.verifiedForAccount ||
          access.decision == FvPolicyDecision.unavailable ||
          access.decision == FvPolicyDecision.declined;
    });
  }

  Future<void> _submitPolicyDecision({required bool accept}) async {
    final identity = _identity;
    if (identity == null || _policyBusy) return;
    ++_policyRefreshRequest;
    setState(() {
      _policyBusy = true;
      _policyError = null;
    });
    try {
      final verified = await FvPolicyAcceptanceService(
        Supabase.instance.client,
      ).submitDecision(accept: accept);
      if (!mounted || _identity?.id != identity.id) return;
      if (verified.accountId != identity.id) {
        throw StateError('Policy account mismatch');
      }
      setState(() {
        _policyAccess = verified;
        _policyPromptDismissed = !accept;
        _acceptedBeforeRefreshFailure = false;
      });
    } catch (_) {
      if (mounted && _identity?.id == identity.id) {
        setState(() {
          _policyError =
              'The decision could not be saved. Check your '
              'connection. You can still browse with restricted access.';
        });
      }
    } finally {
      if (mounted) setState(() => _policyBusy = false);
    }
  }

  Future<void> _refreshPolicyStatus() async {
    final identity = _identity;
    final epoch = _policyLoadEpoch;
    if (identity == null || _policyBusy || !_policyLoaded) return;
    final request = ++_policyRefreshRequest;

    FvPolicyAccess access;
    try {
      access = await FvPolicyAcceptanceService(
        Supabase.instance.client,
      ).loadCurrent();
    } catch (_) {
      // Unexpected backend failures also deny restricted features.
      access = _unavailablePolicy(identity.id);
    }
    if (!mounted ||
        request != _policyRefreshRequest ||
        epoch != _policyLoadEpoch ||
        _identity?.id != identity.id) {
      return;
    }

    final next = reconcilePolicyRefresh(
      accountId: identity.id,
      policyVersion: FvPolicyAcceptanceService.requiredPolicyVersion,
      previous: FvPolicyRefreshState(
        access: _policyAccess ?? _unavailablePolicy(identity.id),
        promptDismissed: _policyPromptDismissed,
        acceptedBeforeRefreshFailure: _acceptedBeforeRefreshFailure,
      ),
      incoming: access,
    );

    setState(() {
      _policyAccess = next.access;
      _policyPromptDismissed = next.promptDismissed;
      _acceptedBeforeRefreshFailure = next.acceptedBeforeRefreshFailure;
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(_refreshPolicyStatus());
    }
  }

  void _reviewPolicy() {
    if (mounted) {
      setState(() {
        _policyPromptDismissed = false;
        _policyError = null;
      });
    }
  }

  Future<void> _loadStartupNotice() async {
    try {
      final notice = await FvStartupUpdateService(
        Supabase.instance.client,
      ).loadLatest(channel: 'internal');

      if (notice == null) {
        if (mounted) setState(() => _updateCheckComplete = true);
        return;
      }

      final preferences = await SharedPreferences.getInstance();
      final lastAcknowledged = preferences.getString(
        _lastAcknowledgedNoticeKey,
      );
      final shouldShow = notice.id.isNotEmpty && notice.id != lastAcknowledged;

      if (!mounted) return;
      setState(() {
        _startupNotice = shouldShow ? notice : null;
        _noticeAcknowledged = !shouldShow;
        _updateCheckComplete = true;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _updateCheckComplete = true);
    }
  }

  Future<void> _acknowledgeStartupNotice() async {
    final notice = _startupNotice;
    if (notice == null) {
      if (mounted) setState(() => _noticeAcknowledged = true);
      return;
    }

    try {
      final preferences = await SharedPreferences.getInstance();
      if (notice.id.isNotEmpty) {
        await preferences.setString(_lastAcknowledgedNoticeKey, notice.id);
      }
    } catch (_) {
      // Local persistence failure must not trap a user on the update notice.
    }

    if (mounted) setState(() => _noticeAcknowledged = true);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _policyRefreshTimer?.cancel();
    _splashTimer?.cancel();
    _subscription?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF9D55FF),
      brightness: Brightness.dark,
      surface: const Color(0xFF100B15),
    );

    return MaterialApp(
      navigatorKey: _navigatorKey,
      debugShowCheckedModeBanner: false,
      title: 'Fameverse',
      theme: ThemeData(
        colorScheme: scheme,
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF0C0810),
        useMaterial3: true,
        navigationBarTheme: NavigationBarThemeData(
          backgroundColor: const Color(0xFF120D17),
          indicatorColor: const Color(0xFF39234F),
          labelTextStyle: WidgetStateProperty.resolveWith((states) {
            return TextStyle(
              fontSize: 11,
              fontWeight: states.contains(WidgetState.selected)
                  ? FontWeight.w800
                  : FontWeight.w600,
              color: states.contains(WidgetState.selected)
                  ? Colors.white
                  : const Color(0xFFA79DAF),
            );
          }),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: const Color(0xFF17121E),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(16),
            borderSide: BorderSide.none,
          ),
        ),
      ),
      home: KeyedSubtree(
        key: FameverseApp.productShellKey,
        child: _buildStartupRoute(),
      ),
    );
  }

  Widget _buildStartupRoute() {
    if (!_splashComplete || !_updateCheckComplete || !_otaStartupComplete) {
      return const _BrandSplash();
    }

    final notice = _startupNotice;
    if (notice != null && !_noticeAcknowledged) {
      return _StartupUpdateNoticeScreen(
        key: FameverseApp.updateNoticeKey,
        notice: notice,
        onContinue: () => unawaited(_acknowledgeStartupNotice()),
      );
    }

    final identity = _identity;
    if (identity == null) {
      return AuthScreen(backend: widget.backend);
    }

    if (!_policyLoaded) return const _BrandSplash();
    final policy = _policyAccess ?? _unavailablePolicy(identity.id);
    if (!policy.hasAccepted && !_policyPromptDismissed) {
      return FameversePolicyConsentScreen(
        key: const Key('build47-startup-policy-gate'),
        busy: _policyBusy,
        access: policy,
        error: _policyError,
        onAccept: () => unawaited(_submitPolicyDecision(accept: true)),
        onDecline: () => unawaited(_submitPolicyDecision(accept: false)),
        onBrowseRestricted: () {
          setState(() => _policyPromptDismissed = true);
        },
      );
    }

    return FameverseBuild23Shell(
      key: ValueKey(identity.id),
      backend: widget.backend,
      liveBackend: widget.liveBackend,
      identity: identity,
      policyAccess: policy,
      onReviewPolicy: _reviewPolicy,
    );
  }
}

class _StartupUpdateNoticeScreen extends StatelessWidget {
  const _StartupUpdateNoticeScreen({
    required this.notice,
    required this.onContinue,
    super.key,
  });

  final FvStartupUpdateNotice notice;
  final VoidCallback onContinue;

  @override
  Widget build(BuildContext context) {
    final versionBits = <String>[
      if (notice.versionLabel != null && notice.versionLabel!.trim().isNotEmpty)
        notice.versionLabel!.trim(),
      if (notice.buildNumber != null) 'Build ${notice.buildNumber}',
    ];

    return Scaffold(
      backgroundColor: const Color(0xFF08060B),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(22, 36, 22, 28),
          children: [
            const _UpdateMark(),
            const SizedBox(height: 28),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
              decoration: BoxDecoration(
                color: const Color(0xFF301844),
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: const Color(0xFF75449A)),
              ),
              child: Text(
                notice.badgeLabel,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Color(0xFFD69BFF),
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.3,
                ),
              ),
            ),
            const SizedBox(height: 18),
            Text(
              notice.title,
              style: const TextStyle(
                fontSize: 30,
                height: 1.05,
                fontWeight: FontWeight.w900,
                letterSpacing: -.6,
              ),
            ),
            if (versionBits.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                versionBits.join(' • '),
                style: const TextStyle(
                  color: Color(0xFFC287E9),
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
            const SizedBox(height: 14),
            if (notice.summary.trim().isNotEmpty)
              Text(
                notice.summary,
                style: const TextStyle(
                  color: Color(0xFFC3B7C7),
                  fontSize: 15,
                  height: 1.5,
                ),
              ),
            if (notice.changelog.isNotEmpty) ...[
              const SizedBox(height: 26),
              const Text(
                'WHAT CHANGED',
                style: TextStyle(
                  color: Color(0xFF988B9E),
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.4,
                ),
              ),
              const SizedBox(height: 10),
              ...notice.changelog.map(
                (item) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(top: 5),
                        child: Icon(
                          Icons.auto_awesome_rounded,
                          size: 13,
                          color: Color(0xFFBB71EF),
                        ),
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Text(
                          item,
                          style: const TextStyle(
                            color: Color(0xFFB8ADBB),
                            height: 1.4,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
            const SizedBox(height: 28),
            FilledButton.icon(
              key: const Key('startup-update-continue'),
              onPressed: onContinue,
              icon: const Icon(Icons.arrow_forward_rounded),
              label: const Text('Continue to Fameverse'),
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(54),
                textStyle: const TextStyle(fontWeight: FontWeight.w900),
              ),
            ),
            const SizedBox(height: 10),
            const Text(
              'This notice comes from the Fameverse backend release channel. It does not install a new binary by itself.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: Color(0xFF776F7A),
                fontSize: 10,
                height: 1.35,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _UpdateMark extends StatelessWidget {
  const _UpdateMark();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 92,
        height: 92,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: const Color(0xFF8149AE), width: 2),
          gradient: const RadialGradient(
            colors: [Color(0xFF3C1854), Color(0xFF130B19)],
          ),
          boxShadow: const [
            BoxShadow(
              color: Color(0x554A1467),
              blurRadius: 32,
              spreadRadius: 2,
            ),
          ],
        ),
        child: const Icon(
          Icons.system_update_alt_rounded,
          size: 42,
          color: Color(0xFFD29BFF),
        ),
      ),
    );
  }
}

class _BrandSplash extends StatelessWidget {
  const _BrandSplash();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      key: FameverseApp.splashKey,
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(0, -.42),
            radius: 1.15,
            colors: [Color(0xFF1D0B2B), Color(0xFF0B0810), Color(0xFF050507)],
            stops: [0, .58, 1],
          ),
        ),
        child: Stack(
          fit: StackFit.expand,
          children: [
            const _GlowField(),
            SafeArea(
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 28),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const _FameverseMark(),
                      const SizedBox(height: 16),
                      const Text(
                        'FAMEVERSE',
                        style: TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w900,
                          letterSpacing: 3.4,
                        ),
                      ),
                      const SizedBox(height: 9),
                      const Text(
                        'CREATORS. FANS. FOREVER.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: Color(0xFFA99AAF),
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 2.4,
                        ),
                      ),
                      const SizedBox(height: 30),
                      SizedBox(
                        width: 92,
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(999),
                          child: const LinearProgressIndicator(
                            minHeight: 4,
                            backgroundColor: Color(0xFF24172C),
                            color: Color(0xFFB86BFF),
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

class _GlowField extends StatelessWidget {
  const _GlowField();

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Stack(
        children: [
          Positioned(
            top: -110,
            left: -80,
            child: Container(
              width: 280,
              height: 280,
              decoration: const BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [Color(0x332A68FF), Color(0x00000000)],
                ),
              ),
            ),
          ),
          Positioned(
            top: 90,
            right: -120,
            child: Container(
              width: 320,
              height: 320,
              decoration: const BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [Color(0x33B44CFF), Color(0x00000000)],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FameverseMark extends StatelessWidget {
  const _FameverseMark();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 94,
      height: 94,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: const Color(0xFF8D4FC7), width: 2),
        gradient: const RadialGradient(
          colors: [Color(0xFF3B1751), Color(0xFF130B19)],
        ),
        boxShadow: const [
          BoxShadow(color: Color(0x553E1059), blurRadius: 34, spreadRadius: 3),
        ],
      ),
      child: const Stack(
        alignment: Alignment.center,
        children: [
          Positioned(
            top: 13,
            child: Icon(
              Icons.workspace_premium_rounded,
              size: 32,
              color: Color(0xFFC57BFF),
            ),
          ),
          Positioned(
            bottom: 13,
            child: Text(
              'F',
              style: TextStyle(
                fontSize: 38,
                height: 1,
                fontWeight: FontWeight.w900,
                fontStyle: FontStyle.italic,
                color: Color(0xFFE1AEFF),
                shadows: [Shadow(color: Color(0xFFB34DFF), blurRadius: 15)],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
