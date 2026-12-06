part of 'stream_viewer_live_screen.dart';

mixin _ViewerTaps on _ViewerStateBase {
  @override
  void _tapStage() {
    if (!fvCanCaptureLiveTap(
      joined: _joinedOnce,
      foreground: _tapForeground,
      available:
          !_connecting &&
          !_connectCancelled &&
          _error == null &&
          _activity != null,
    )) {
      return;
    }
    _tapBuffer.add(_tapClock.elapsedMicroseconds / 1000.0);
    final serial = _localTapCount + 1;
    setState(() {
      _localTapCount = serial;
      _tapBursts.add(serial);
      if (_tapBursts.length > 14) _tapBursts.removeAt(0);
    });
    Future<void>.delayed(const Duration(milliseconds: 900), () {
      if (!mounted) return;
      setState(() => _tapBursts.remove(serial));
    });
    if (_tapBuffer.length >= 100) _flushTapBuffer();
  }

  @override
  void _queueTapBuffer() {
    if (_tapBuffer.isEmpty) return;
    final batch = List<double>.from(_tapBuffer);
    _tapBuffer.clear();
    final first = batch.first;
    _tapQueue.add({
      'id': 'tap-${DateTime.now().microsecondsSinceEpoch}',
      'times': batch.map((value) => value - first).toList(),
    });
  }

  @override
  void _flushTapBuffer() {
    _queueTapBuffer();
    unawaited(_drainTapQueue());
  }

  @override
  Future<void> _drainTapQueue() async {
    if (_tapDraining || _tapQueue.isEmpty) return;
    _tapDraining = true;
    try {
      while (_tapQueue.isNotEmpty) {
        final batch = _tapQueue.first;
        try {
          final result = await widget.liveBackend.recordTapBatch(
            roomId: widget.room.id,
            batchId: batch['id'] as String,
            timestamps: (batch['times'] as List).cast<double>(),
          );
          _tapQueue.removeAt(0);
          _tapSync.acceptCommittedTotal(result.totalRawTaps);
          if (result.classification == 'rejected') {
            break;
          }
        } catch (_) {
          break;
        }
      }
    } finally {
      _tapDraining = false;
    }
  }

  @override
  Future<void> _toggleFollow() async {
    if (_followBusy || widget.room.hostUserId == widget.identity.id) return;
    setState(() => _followBusy = true);
    final next = !_following;
    try {
      await widget.backend.setFollowing(
        userId: widget.identity.id,
        targetId: widget.room.hostUserId,
        following: next,
      );
      if (mounted) setState(() => _following = next);
    } catch (_) {
      if (mounted) _showMessage('Could not update that connection.');
    } finally {
      if (mounted) setState(() => _followBusy = false);
    }
  }
}
