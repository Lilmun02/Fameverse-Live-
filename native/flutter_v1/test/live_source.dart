import 'dart:io';

/// Read the real viewer library and every declared part, in source order.
String readLiveSource(String path) {
  final file = File(path);
  final main = file.readAsStringSync();
  final sources = <String>[main];
  final pattern = RegExp(r"^part '([^']+)';$", multiLine: true);
  for (final match in pattern.allMatches(main)) {
    sources.add(
      File('${file.parent.path}/${match.group(1)}').readAsStringSync(),
    );
  }
  return sources.join('\n');
}

String readViewerSource() =>
    readLiveSource('lib/features/live/stream_viewer_live_screen.dart');

Future<String> readViewerSourceAsync() => Future.value(readViewerSource());
