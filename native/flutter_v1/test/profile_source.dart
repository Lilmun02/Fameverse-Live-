import 'dart:io';

String readProfileSource() {
  const names = [
    'native_profile_build23.dart',
    'native_profile_settings_part.dart',
    'native_profile_widgets_part.dart',
  ];
  final sources = <String>[];
  for (final name in names) {
    sources.add(File('lib/features/profile/$name').readAsStringSync());
  }
  return sources.join('\n');
}
