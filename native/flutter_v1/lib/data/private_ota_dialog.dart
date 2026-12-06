import 'package:flutter/material.dart';
import 'package:shorebird_code_push/shorebird_code_push.dart';

import 'private_ota_service.dart';

const _startupLookupTimeout = Duration(seconds: 5);

bool get _isForeground =>
    WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed;

/// Explicit private QA update action. Does not terminate the process or sign out.
Future<void> showPrivateOtaDialog(
  BuildContext context, {
  required PrivateOtaService service,
  required bool Function() canUpdate,
}) async {
  if (!_isForeground || !service.isAvailable || !canUpdate()) return;
  var foregroundEpoch = 0;
  final lifecycle = AppLifecycleListener(
    onStateChange: (state) {
      if (state != AppLifecycleState.resumed) foregroundEpoch++;
    },
  );
  try {
    // Normal startup is waiting on this dialog, not on the staging network.
    // Ignore a late result or one from a prior foreground session.
    var expired = false;
    bool lookupIsCurrent() =>
        !expired &&
        context.mounted &&
        foregroundEpoch == 0 &&
        _isForeground &&
        canUpdate();

    Future<UpdateStatus> lookup() async {
      UpdateStatus result;
      try {
        result = await service.check();
      } catch (_) {
        result = UpdateStatus.unavailable;
      }
      if (!lookupIsCurrent() ||
          (result != UpdateStatus.upToDate &&
              result != UpdateStatus.unavailable)) {
        return result;
      }

      // A cold-start lookup can race connectivity or patch propagation.
      // Retry once, within the original startup budget, never during a live.
      await Future<void>.delayed(const Duration(milliseconds: 750));
      if (!lookupIsCurrent()) return UpdateStatus.unavailable;
      try {
        return await service.check();
      } catch (_) {
        return UpdateStatus.unavailable;
      }
    }

    final status = await lookup().timeout(
      _startupLookupTimeout,
      onTimeout: () {
        expired = true;
        return UpdateStatus.unavailable;
      },
    );
    if (!context.mounted ||
        foregroundEpoch != 0 ||
        !_isForeground ||
        !canUpdate()) {
      return;
    }
    if (status != UpdateStatus.outdated &&
        status != UpdateStatus.restartRequired) {
      return;
    }
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _PrivateOtaDialog(
        service: service,
        canUpdate: canUpdate,
        foregroundEpoch: () => foregroundEpoch,
        restartRequired: status == UpdateStatus.restartRequired,
      ),
    );
  } finally {
    lifecycle.dispose();
  }
}

class _PrivateOtaDialog extends StatefulWidget {
  const _PrivateOtaDialog({
    required this.service,
    required this.canUpdate,
    required this.foregroundEpoch,
    required this.restartRequired,
  });

  final PrivateOtaService service;
  final bool Function() canUpdate;
  final int Function() foregroundEpoch;
  final bool restartRequired;

  @override
  State<_PrivateOtaDialog> createState() => _PrivateOtaDialogState();
}

class _PrivateOtaDialogState extends State<_PrivateOtaDialog> {
  bool _busy = false;
  bool _ready = false;
  bool _deferred = false;
  String? _error;

  bool _canContinueUpdate() =>
      mounted && !_deferred && _isForeground && widget.canUpdate();

  void _continueInApp() {
    _deferred = true;
    Navigator.of(context).pop();
  }

  Future<void> _download() async {
    if (_busy || !_canContinueUpdate()) return;
    final startedIn = widget.foregroundEpoch();
    bool canContinueAttempt() =>
        _canContinueUpdate() && widget.foregroundEpoch() == startedIn;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final status = await widget.service.download(
        canUpdate: canContinueAttempt,
      );
      if (!canContinueAttempt()) return;
      setState(() {
        _ready = status == UpdateStatus.restartRequired;
        if (!_ready) _error = 'Update not ready. Please try again.';
      });
    } catch (_) {
      if (canContinueAttempt()) {
        setState(() => _error = 'Update failed. Please try again.');
      }
    } finally {
      if (mounted && !_deferred) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ready = _ready || widget.restartRequired;
    return PopScope(
      canPop: !_busy,
      child: AlertDialog(
        title: Text(ready ? 'Update ready' : 'Update available'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              ready
                  ? 'Close and reopen Fameverse to activate the update.'
                  : _busy
                  ? 'You can keep using Fameverse while a download finishes. '
                        'An update only takes effect after you reopen the app.'
                  : 'Download the private test update.',
            ),
            if (_busy) const LinearProgressIndicator(),
            if (_error != null) Text(_error!),
          ],
        ),
        actions: [
          TextButton(
            onPressed: _continueInApp,
            child: Text(
              ready ? 'OK' : (_busy ? 'Continue without restarting' : 'Later'),
            ),
          ),
          if (!ready)
            TextButton(
              onPressed: _busy ? null : _download,
              child: const Text('Update'),
            ),
        ],
      ),
    );
  }
}
