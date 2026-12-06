import 'package:flutter/foundation.dart';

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
