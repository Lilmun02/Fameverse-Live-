import 'package:fameverse_live/features/live/native_live_components.dart';
import 'package:fameverse_live/features/live/stream_live_shared.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('comment tap resolves the author ID, not the display name', (
    tester,
  ) async {
    final opened = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FvLiveChatList(
            messages: const [
              FvLiveChatMessage(
                id: 'one',
                user: 'Same name',
                userId: 'author-one',
                text: 'Hello',
              ),
              FvLiveChatMessage(
                id: 'two',
                user: 'Same name',
                userId: 'author-two',
                text: 'Second message',
              ),
              FvLiveChatMessage(
                id: 'three',
                user: 'Unknown',
                text: 'No author ID',
              ),
            ],
            onUserTap: opened.add,
          ),
        ),
      ),
    );
    await tester.tap(find.text('Second message'));
    await tester.tap(find.text('Hello'));
    await tester.tap(find.text('No author ID'));
    expect(opened, ['author-two', 'author-one']);
  });
}
