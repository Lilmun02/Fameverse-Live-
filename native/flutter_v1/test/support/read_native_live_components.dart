import 'dart:io';

String readNativeLiveComponents() => [
  'lib/features/live/native_live_components.dart',
  'lib/features/live/native_gift_overlay_part.dart',
  'lib/features/live/native_gift_tray_part.dart',
].map((path) => File(path).readAsStringSync()).join('\n');
