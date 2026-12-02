import 'dart:io';

String readProfileSource() => [
  'native_profile_build23.dart',
  'native_profile_settings_part.dart',
  'native_profile_widgets_part.dart',
].map((name) => File('lib/features/profile/$name').readAsStringSync()).join('\n');
