import 'dart:async';

/// Reconciles one live room with its authoritative persisted raw tap total.
/// No writes, no optimistic cross-device broadcasts and no overlapping reads.
/// The owner must stop this instance when the room is left or backgrounded.
class FvLiveTapSync {
  FvLiveTapSync({
    required this.loadTotal,
    required this.onTotal,
    required int initialTotal,
    this.interval = const Duration(seconds: 1),
  }) : _total = initialTotal;

  final Future<int> Function() loadTotal;
  final void Function(int) onTotal;
  final Duration interval;
  int _total;
  int _epoch = 0;
  bool _active = false;
  bool _reading = false;
  bool _refreshAfterRead = false;
  Timer? _timer;

  int get total => _total;

  void start() {
    if (_active) return;
    _active = true;
    _epoch++;
    _timer = Timer.periodic(interval, (_) => unawaited(refresh()));
    if (_reading) {
      _refreshAfterRead = true;
    } else {
      unawaited(refresh());
    }
  }

  void stop() {
    _active = false;
    _epoch++;
    _refreshAfterRead = false;
    _timer?.cancel();
    _timer = null;
  }

  /// Reconcile an acknowledged server write without adding a delta again.
  void acceptCommittedTotal(int value) {
    if (!_active || value <= _total) return;
    _total = value;
    onTotal(value);
  }

  Future<void> refresh() async {
    if (!_active || _reading) return;
    _reading = true;
    final epoch = _epoch;
    try {
      final value = await loadTotal();
      if (_active && epoch == _epoch) acceptCommittedTotal(value);
    } catch (_) {
      // Preserve the last confirmed count and retry on the next interval.
    } finally {
      _reading = false;
      if (_active && _refreshAfterRead) {
        _refreshAfterRead = false;
        unawaited(refresh());
      }
    }
  }
}
