import 'package:shorebird_code_push/shorebird_code_push.dart';

/// Private QA only. Never selects the production patch track.
class PrivateOtaService {
  PrivateOtaService({ShorebirdUpdater? updater})
    : _updater = updater ?? ShorebirdUpdater();

  final ShorebirdUpdater _updater;
  bool _busy = false;

  bool get isAvailable => _updater.isAvailable;
  bool get isBusy => _busy;

  Future<UpdateStatus> check() =>
      _updater.checkForUpdate(track: UpdateTrack.staging);

  /// Called by the explicit Update action, outside active live sessions.
  /// A restart-required result must be presented without terminating the app.
  Future<UpdateStatus> download({required bool Function() canUpdate}) async {
    if (_busy || !canUpdate() || !isAvailable) {
      throw StateError('OTA update unavailable or unsafe');
    }
    _busy = true;
    try {
      final status = await check();
      if (status != UpdateStatus.outdated) return status;
      if (!canUpdate()) throw StateError('OTA update no longer safe');
      await _updater.update(track: UpdateTrack.staging);
      // If the dialog was dismissed while an existing download completed, the
      // next normal launch (not this stale dialog) checks the pending patch.
      if (!canUpdate()) return UpdateStatus.unavailable;
      return await check();
    } finally {
      _busy = false;
    }
  }
}
