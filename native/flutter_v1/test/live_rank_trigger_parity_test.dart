import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/features/live/fv_owner_broadcast_overlay.dart';
import 'package:fameverse_live/features/live/native_live_components.dart';

void main() {
  for (final host in [false, true]) {
    final role = host ? 'host' : 'viewer';
    testWidgets('Ranks is separately tappable below $role identity', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final comment = TextEditingController();
      addTearDown(comment.dispose);
      var ranks = 0;
      var profile = 0;
      var follows = 0;
      var viewers = 0;
      var taps = 0;
      var closes = 0;
      const room = FvLiveRoom(
        id: 'room',
        hostUserId: 'host',
        title: 'Live',
        fameTaps: 0,
        host: FvProfile(
          id: 'host',
          displayName: 'A long creator display name',
          username: 'creator',
          bio: '',
          avatarUrl: null,
          createdAt: null,
        ),
      );
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: FvOwnerBroadcastOverlay(
              room: room,
              isHost: host,
              call: null,
              fameTaps: 0,
              messages: const [],
              comment: comment,
              keyboardVisible: false,
              onProfile: () => profile++,
              onRankings: () => ranks++,
              onViewers: () => viewers++,
              onTaps: () => taps++,
              onClose: () => closes++,
              onSend: () {},
              onMenu: () {},
              showGiftActions: false,
              onFollow: host ? null : () => follows++,
            ),
          ),
        ),
      );
      final identity = find.byKey(const Key('live-host-identity-bubble'));
      final rank = find.byKey(
        Key(host ? 'host-live-rankings-left' : 'viewer-live-rankings-button'),
      );
      expect(identity, findsOneWidget);
      final avatar = find.descendant(
        of: identity,
        matching: find.byType(NativeProfileAvatar),
      );
      expect(tester.widget<NativeProfileAvatar>(avatar).radius, 11);
      expect(tester.getSize(identity).height, lessThanOrEqualTo(31));
      expect(rank, findsOneWidget);
      expect(
        tester.getTopLeft(rank).dy,
        greaterThan(tester.getBottomLeft(identity).dy),
      );
      expect(find.descendant(of: identity, matching: rank), findsNothing);
      if (!host) {
        final follow = find.descendant(
          of: identity,
          matching: find.text('Follow'),
        );
        await tester.tap(follow);
        expect(follows, 1);
      }
      final viewerStat = find.byKey(const Key('live-viewer-stat'));
      final tapsStat = find.byKey(const Key('live-fametaps-stat'));
      final close = find.byTooltip(host ? 'End live' : 'Leave live');
      final menu = find.byTooltip(host ? 'Live controls' : 'Live actions');
      expect(close, findsOneWidget);
      expect(menu, findsOneWidget);
      expect(
        tester.getRect(rank).overlaps(tester.getRect(viewerStat)),
        isFalse,
      );
      expect(tester.getRect(rank).overlaps(tester.getRect(tapsStat)), isFalse);
      expect(tester.getCenter(viewerStat).dy, tester.getCenter(tapsStat).dy);
      expect(
        tester.getTopRight(viewerStat).dx,
        lessThan(tester.getTopLeft(tapsStat).dx),
      );
      await tester.tap(viewerStat);
      expect(viewers, 1);
      expect(taps, 0);
      await tester.tap(tapsStat);
      expect(taps, 1);
      expect(ranks, 0);
      await tester.tap(rank);
      expect(ranks, 1);
      expect(profile, 0);
      await tester.tap(find.text(room.host.displayName));
      expect(profile, 1);
      tester.view.physicalSize = const Size(390, 844);
      await tester.pump();
      expect(tester.widget<NativeProfileAvatar>(avatar).radius, 13.5);
      await tester.tap(close);
      expect(closes, 1);
      expect(tester.takeException(), isNull);
    });
  }
}
