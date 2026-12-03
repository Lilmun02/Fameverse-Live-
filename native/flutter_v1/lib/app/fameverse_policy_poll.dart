part of 'fameverse_app.dart';

extension _FameversePolicyPoll on _FameverseAppState {
  bool get _isPolicyForeground {
    final state = WidgetsBinding.instance.lifecycleState;
    return state == null || state == AppLifecycleState.resumed;
  }

  void _syncPolicyTimer() {
    if (!_isPolicyForeground || _identity == null) {
      _policyRefreshTimer?.cancel();
      _policyRefreshTimer = null;
      return;
    }
    _policyRefreshTimer ??= Timer.periodic(const Duration(minutes: 5), (_) {
      unawaited(_refreshPolicyStatus());
    });
  }
}
