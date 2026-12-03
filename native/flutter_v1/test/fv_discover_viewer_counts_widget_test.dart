import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/features/shell/fameverse_discover_screen.dart';

const _profile = FvProfile(
  id: 'member',
  displayName: 'Creator',
  username: 'creator',
  bio: '',
  avatarUrl: null,
  createdAt: null,
);

const _network = FvFollowNetwork(
  followers: [],
  following: [],
  followerIds: {},
  followingIds: {},
);

FvLiveRoom _room(String id, int? count) => FvLiveRoom(
  id: id,
  hostUserId: _profile.id,
  title: id,
  fameTaps: 900,
  host: _profile,
  viewerCount: count,
);

void main() {
  testWidgets('Discover shows viewers instead of taps', (tester) async {
    tester.view.physicalSize = const Size(430, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    String? selected;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FameverseDiscoverScreen(
            profile: _profile,
            network: _network,
            creators: const [],
            rooms: [_room('Counted live', 7), _room('Unknown live', null)],
            loading: false,
            onRefresh: () async {},
            onToggleFollow: (_) {},
            onCreatorSelected: (_) {},
            followBusy: false,
            onOpenProfile: () {},
            onRoomSelected: (room) => selected = room.id,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('7 viewers'), findsOneWidget);
    expect(find.text('— viewers'), findsOneWidget);
    expect(find.text('F 900'), findsNothing);
    await tester.tap(find.text('Counted live'));
    expect(selected, 'Counted live');
  });
}
