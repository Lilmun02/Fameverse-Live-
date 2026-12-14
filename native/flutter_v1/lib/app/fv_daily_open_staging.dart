import 'dart:async';
import 'dart:io';

import 'package:flutter/widgets.dart';

/// This writer is available only on a deliberately configured isolated project.
class FvDailyOpenQaConfig {
  const FvDailyOpenQaConfig._(this.url, this.publishableKey);

  final Uri url;
  final String publishableKey;

  static FvDailyOpenQaConfig? parse({
    required bool enabled,
    required String url,
    required String publishableKey,
    required String productionUrl,
  }) {
    if (!enabled) return null;
    final target = Uri.tryParse(url);
    final production = Uri.tryParse(productionUrl);
    if (target == null ||
        production == null ||
        target.scheme != 'https' ||
        !RegExp(r'^[a-z0-9]{20}\.supabase\.co$').hasMatch(target.host) ||
        target.host == production.host ||
        target.hasPort ||
        target.userInfo.isNotEmpty ||
        target.hasQuery ||
        target.hasFragment ||
        (target.path.isNotEmpty && target.path != '/') ||
        !RegExp(r'^sb_publishable_[A-Za-z0-9_-]+$').hasMatch(publishableKey)) {
      return null;
    }
    return FvDailyOpenQaConfig._(target, publishableKey);
  }

  Uri get endpoint => url.replace(path: '/rest/v1/rpc/record_daily_open');

  /// A request is bound to the bearer of the observed account at dispatch.
  /// No date, timezone, user ID or duration is sent as a request parameter.
  Future<void> record(String accessToken) async {
    final http = HttpClient()..connectionTimeout = const Duration(seconds: 5);
    try {
      final request = await http.postUrl(endpoint);
      request.followRedirects = false;
      request.headers
        ..set('apikey', publishableKey)
        ..set(HttpHeaders.authorizationHeader, 'Bearer $accessToken')
        ..contentType = ContentType.json;
      request.write('{}');
      final response = await request.close().timeout(
        const Duration(seconds: 7),
      );
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw StateError('Daily open evidence was not accepted.');
      }
      await response.drain<void>().timeout(const Duration(seconds: 7));
    } finally {
      http.close(force: true);
    }
  }
}

class FvDailyOpenAuthSignal {
  const FvDailyOpenAuthSignal(this.account, {this.reauthenticated = false});

  final String? account;
  final bool reauthenticated;
}

/// Observe actual signed-in app opens without blocking app startup. The
/// database owns time, membership eligibility, and per-UTC-day deduplication.
class FvDailyOpenObserver extends StatefulWidget {
  const FvDailyOpenObserver({
    required this.initialAccount,
    required this.authChanges,
    required this.record,
    required this.child,
    super.key,
  });

  final String? initialAccount;
  final Stream<FvDailyOpenAuthSignal> authChanges;
  final Future<void> Function(String account) record;
  final Widget child;

  @override
  State<FvDailyOpenObserver> createState() => _FvDailyOpenObserverState();
}

class _FvDailyOpenObserverState extends State<FvDailyOpenObserver>
    with WidgetsBindingObserver {
  StreamSubscription<FvDailyOpenAuthSignal>? _auth;
  String? _account;
  bool _foreground = false;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    final binding = WidgetsBinding.instance;
    binding.addObserver(this);
    _foreground = binding.lifecycleState == AppLifecycleState.resumed;
    _account = widget.initialAccount;
    _auth = widget.authChanges.listen(_onAuth, onError: (Object _) {});
    _schedule();
  }

  void _onAuth(FvDailyOpenAuthSignal signal) {
    if (signal.account == _account && !signal.reauthenticated) return;
    _account = signal.account;
    _schedule();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final foreground = state == AppLifecycleState.resumed;
    if (_foreground == foreground) return;
    _foreground = foreground;
    _schedule();
  }

  void _schedule() {
    final generation = ++_generation;
    final account = _account;
    if (!_foreground || account == null || account.isEmpty) return;
    unawaited(
      Future<void>.microtask(() async {
        if (!mounted || generation != _generation) return;
        try {
          await widget.record(account);
        } catch (_) {
          // The next real foreground/auth trigger retries without a timer.
        }
      }),
    );
  }

  @override
  void dispose() {
    _generation++;
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_auth?.cancel());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
