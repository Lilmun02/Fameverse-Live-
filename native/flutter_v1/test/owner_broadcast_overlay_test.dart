import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/features/live/fv_owner_broadcast_overlay.dart';
import 'package:fameverse_live/features/live/native_live_components.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _host = FvProfile(
  id: 'host',
  displayName: 'Long creator display name',
  username: 'host',
  bio: '',
  avatarUrl: null,
  createdAt: null,
);
const _room = FvLiveRoom(
  id: 'room',
  hostUserId: 'host',
  title: 'Live',
  fameTaps: 27,
  host: _host,
);
const _messages = [
  FvLiveChatMessage(
    id: '1',
    user: 'Supporter',
    userId: 'supporter',
    text: 'Sent a rose',
    kind: 'gift',
  ),
  FvLiveChatMessage(id: '2', user: 'Viewer', userId: 'viewer', text: 'Hello'),
];

void main() {
  for (final size in [const Size(320, 568), const Size(430, 932)]) {
    testWidgets('saved broadcast roles are wired at $size', (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = size;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final comment = TextEditingController();
      addTearDown(comment.dispose);
      final events = <String>[];
      Future<void> mount(bool isHost, {bool keyboard = false}) async {
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: FvOwnerBroadcastOverlay(
                room: _room,
                isHost: isHost,
                call: null,
                fameTaps: _room.fameTaps,
                messages: _messages,
                comment: comment,
                keyboardVisible: keyboard,
                onProfile: () => events.add('profile'),
                onRankings: () => events.add('rankings'),
                onViewers: () => events.add('views'),
                onTaps: () => events.add('taps'),
                onClose: () => events.add(isHost ? 'end' : 'leave'),
                onSend: () => events.add('send'),
                onMenu: () => events.add('menu'),
                showGiftActions: !isHost,
                onGift: isHost ? null : () => events.add('gift'),
                onFollow: isHost ? null : () => events.add('follow'),
                onCommentProfile: (id) => events.add(id),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      }

      await mount(false);
      expect(find.text('F 27'), findsOneWidget);
      expect(find.text('Follow'), findsOneWidget);
      expect(find.text('Check-in'), findsNothing);
      await tester.tap(find.byKey(const Key('viewer-leave-live')));
      await tester.tap(find.byKey(const Key('viewer-f-menu-button')));
      await tester.tap(find.byKey(const Key('viewer-gift-button')));
      await tester.tap(find.byKey(const Key('broadcast-rose-button')));
      await tester.tap(find.byKey(const Key('broadcast-send-comment')));
      await tester.tap(find.byKey(const Key('viewer-live-rankings-button')));
      await tester.tap(find.text('Follow'));
      await tester.tap(find.text('F 27'));
      await tester.tap(find.text('—'));
      expect(events, [
        'leave',
        'menu',
        'gift',
        'gift',
        'send',
        'rankings',
        'follow',
        'taps',
        'views',
      ]);
      expect(tester.takeException(), isNull);

      events.clear();
      await mount(true);
      expect(find.text('Follow'), findsNothing);
      expect(find.byKey(const Key('viewer-leave-live')), findsNothing);
      expect(find.byKey(const Key('owner-host-gift-button')), findsNothing);
      expect(find.byKey(const Key('broadcast-rose-button')), findsNothing);
      await tester.tap(find.byKey(const Key('native-end-live')));
      await tester.tap(find.byKey(const Key('host-f-menu-button')));
      await tester.tap(find.byKey(const Key('host-live-rankings-left')));
      expect(events, ['end', 'menu', 'rankings']);

      await mount(false, keyboard: true);
      expect(find.byKey(const Key('broadcast-send-comment')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
