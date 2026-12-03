part of 'fameverse_app.dart';

extension _FameverseStartupView on _FameverseAppState {
  Widget _buildApp(BuildContext context) {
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
        onAccept: () =>
            unawaited(_submitPolicyDecision(identity.id, accept: true)),
        onDecline: () =>
            unawaited(_submitPolicyDecision(identity.id, accept: false)),
        onBrowseRestricted: _browseRestricted,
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
