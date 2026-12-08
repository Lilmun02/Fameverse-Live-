import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'live_source.dart';

void main() {
  group('Build 47 keyboard-safe Live chat regression', () {
    for (final filename in [
      'stream_host_live_screen.dart',
      'stream_viewer_live_screen.dart',
    ]) {
      test('$filename resizes chat while a software keyboard is visible', () {
        final source = readLiveSource('lib/features/live/$filename');
        expect(source, contains('resizeToAvoidBottomInset: true'));
        expect(source, contains('MediaQuery.viewInsetsOf(context).bottom > 0'));
        expect(source, contains('keyboardVisible: keyboardVisible'));
        expect(source, contains('messages: _chat'));
        final overlay = File(
          'lib/features/live/fv_owner_broadcast_overlay.dart',
        ).readAsStringSync();
        expect(overlay, contains('final chatTop = keyboardVisible'));
        expect(overlay, contains('Expanded('));
        expect(overlay, contains('FvLiveChatList('));
        expect(overlay, contains('FvLiveCommentComposer('));
      });
    }
  });
}
