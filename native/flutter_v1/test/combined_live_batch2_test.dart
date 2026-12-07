import 'dart:io';

import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/features/live/native_live_components.dart';
import 'package:fameverse_live/features/live/native_live_profile_sheet.dart';
import 'package:fameverse_live/features/live/stream_live_shared.dart';
import 'package:fameverse_live/features/live/stream_viewer_live_screen.dart';
import 'package:fameverse_live/features/shell/fameverse_vertical_live_feed.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _identity = FvIdentity(id: 'self', email: 'self@example.test');
const _self = FvProfile(
  id: 'self',
  displayName: 'Self',
  username: 'self',
  bio: '',
  avatarUrl: null,
  createdAt: null,
);
const _host = FvProfile(
  id: 'host',
  displayName: 'Host',
  username: 'host',
  bio: 'Public bio',
  avatarUrl: null,
  createdAt: null,
);
const _room = FvLiveRoom(
  id: 'room',
  hostUserId: 'host',
  title: 'Live room',
  fameTaps: 0,
  host: _host,
);

class _Backend implements FameverseBackend {
  final List<String> networkRequests = [];

  @override
  Future<FvFollowNetwork> loadFollowNetwork(String userId) async {
    networkRequests.add(userId);
    return const FvFollowNetwork(
      followers: [_host],
      following: [],
      followerIds: {'host'},
      followingIds: {},
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _LiveBackend implements FameverseLiveBackend {
  final List<String> statsRequests = [];

  @override
  Future<List<FvViewerIdentityStats>> loadViewerIdentityStats({
    required String roomId,
    required List<String> userIds,
  }) async {
    statsRequests.addAll(userIds);
    return const [];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets('Home shows room invitation instead of mounting a live', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FameverseVerticalLiveFeed(
            backend: _Backend(),
            liveBackend: _LiveBackend(),
            identity: _identity,
            profile: _self,
            rooms: const [_room],
            followingIds: const {},
            onOpenDiscover: () => fail('Unexpected Discover navigation'),
            onOpenStories: () {},
            onRefresh: () async {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home-live-explicit-join')), findsOneWidget);
    expect(find.byType(NativeViewerLiveScreen), findsNothing);
    expect(find.text('For You'), findsNothing);
    expect(find.text('Discover'), findsNothing);
  });

  testWidgets('Other profile never requests or renders private stats', (
    tester,
  ) async {
    final backend = _Backend();
    final live = _LiveBackend();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NativeLiveProfileSheet(
            liveBackend: live,
            backend: backend,
            identity: _identity,
            roomId: _room.id,
            profile: _host,
            publicGifterLevelLoader: (roomId, userId) async => 23,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(live.statsRequests, isEmpty);
    expect(backend.networkRequests, ['self']);
    expect(find.text('Public bio'), findsOneWidget);
    expect(find.text('Host'), findsNothing);
    expect(find.text('@host'), findsNothing);
    expect(find.text('Follow back'), findsOneWidget);
    expect(find.text('Gifter Lv. 23'), findsOneWidget);
    expect(find.text('Followers'), findsNothing);
    expect(find.text('Following'), findsNothing);
    expect(find.text('Gift coins'), findsNothing);
    expect(find.byType(LinearProgressIndicator), findsNothing);
  });

  testWidgets('Self profile has counts and no progress or follow control', (
    tester,
  ) async {
    final live = _LiveBackend();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NativeLiveProfileSheet(
            liveBackend: live,
            identity: _identity,
            roomId: _room.id,
            profile: _self,
            backend: _Backend(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(live.statsRequests, ['self']);
    expect(find.text('Self'), findsOneWidget);
    expect(find.text('@self'), findsOneWidget);
    expect(find.text('Followers'), findsOneWidget);
    expect(find.text('Following'), findsOneWidget);
    expect(find.text('Gift coins'), findsNothing);
    expect(find.byType(LinearProgressIndicator), findsNothing);
    expect(
      find.byKey(const Key('native-live-profile-follow-button')),
      findsNothing,
    );
  });

  testWidgets('Tapping a chat identity sends the actual user ID', (
    tester,
  ) async {
    String? selected;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FvLiveChatList(
            messages: const [
              FvLiveChatMessage(
                id: 'comment-1',
                user: 'Host',
                userId: 'host',
                text: 'Hello',
              ),
            ],
            onProfileTap: (id) => selected = id,
          ),
        ),
      ),
    );
    await tester.tap(find.text('Host'));
    expect(selected, 'host');
  });

  test('Manual recovery is limited to the same active room', () {
    final actions = File(
      'lib/features/live/stream_viewer_actions_part.dart',
    ).readAsStringSync();
    expect(actions, contains("Key('viewer-recover-connection')"));
    expect(actions, contains('room.id == widget.room.id'));
    expect(actions, contains('if (currentRoom == null)'));
    expect(actions, contains('_exitEndedLive();'));
    expect(actions, contains('await _disposeTransport();'));
    expect(actions, contains('!_selfIsCohost'));
  });
}
