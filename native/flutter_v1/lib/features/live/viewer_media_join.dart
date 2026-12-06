import 'package:flutter/foundation.dart';
import 'package:stream_video_flutter/stream_video_flutter.dart';

/// A receive-only Android viewer can join calls with ordinary audio.
/// Stream 1.6.0 knows the room's HiFi setting only after joining.
Future<void> joinViewerMedia({
  required TargetPlatform platform,
  required Future<void> Function() join,
  required bool Function() hifiEnabled,
  required void Function(bool requiredForJoin) configureVoice,
}) async {
  if (platform != TargetPlatform.android) {
    configureVoice(true);
  }
  await join();
  if (platform == TargetPlatform.android && hifiEnabled()) {
    configureVoice(false);
  }
}

enum ViewerRecoveryPhase { idle, reconnecting, connected, failed, ended }

/// Bound the SDK's existing same-call recovery on Android only.
CallPreferences? viewerRecoveryPreferences(TargetPlatform platform) {
  if (platform != TargetPlatform.android) return null;
  return DefaultCallPreferences(
    reconnectTimeout: const Duration(seconds: 45),
    networkAvailabilityTimeout: const Duration(seconds: 45),
  );
}

/// Do not initiate a new join or create a call in response to these states.
ViewerRecoveryPhase viewerRecoveryPhase(CallStatus status) {
  if (status is CallStatusDisconnected) {
    final reason = status.reason;
    if (reason is DisconnectReasonEnded ||
        reason is DisconnectReasonCallEnded) {
      return ViewerRecoveryPhase.ended;
    }
    return ViewerRecoveryPhase.failed;
  }
  if (status is CallStatusReconnectionFailed) {
    return ViewerRecoveryPhase.failed;
  }
  if (status.isReconnecting || status.isMigrating) {
    return ViewerRecoveryPhase.reconnecting;
  }
  if (status.isConnected) return ViewerRecoveryPhase.connected;
  return ViewerRecoveryPhase.idle;
}
