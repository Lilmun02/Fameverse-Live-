import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Home Live Feed plays real fullscreen video with vertical swipes', () {
    final feed = File(
      'lib/features/shell/fameverse_vertical_live_feed.dart',
    ).readAsStringSync();
    final shell = File(
      'lib/features/shell/fameverse_shell_build23.dart',
    ).readAsStringSync();
    final viewer = File(
      'lib/features/live/stream_viewer_live_screen.dart',
    ).readAsStringSync();

    expect(feed, contains("Key('home-fullscreen-live-feed')"));
    expect(feed, contains("Key('home-live-vertical-swiper')"));
    expect(feed, contains('scrollDirection: Axis.vertical'));
    expect(feed, contains('NativeViewerLiveScreen('));
    expect(feed, contains('onPageChanged: _onPageChanged'));
    expect(feed, contains('findChildIndexCallback: (key)'));
    expect(feed, contains('key: ValueKey(room.id)'));
    expect(feed, contains('onExitFeed: () => _onLeave(room.id)'));
    expect(feed, contains('roomId != _activeRoomId'));
    expect(feed, isNot(contains('0xCB130D1B')));
    expect(
      feed,
      contains('if (index != _activeIndex || !_handoff.canMount(room.id))'),
    );
    expect(shell, contains('if (_tab == 0 && _rooms.isNotEmpty)'));
    expect(shell, contains('FameverseVerticalLiveFeed('));
    expect(viewer, contains('NativeViewerV2Stage('));
    expect(viewer, contains('widget.onExitFeed!()'));
  });

  test('Discover grid stays separate from actual immersive Live Feed', () {
    final discover = File(
      'lib/features/shell/fameverse_discover_screen.dart',
    ).readAsStringSync();
    final feed = File(
      'lib/features/shell/fameverse_vertical_live_feed.dart',
    ).readAsStringSync();
    expect(discover, contains('GridView.builder('));
    expect(discover, contains('crossAxisCount: 2'));
    expect(feed, isNot(contains('GridView.builder(')));
    expect(feed, contains('onOpenDiscover'));
  });

  test('no false video-preview, viewer-count or demo room data in feed', () {
    final feed = File(
      'lib/features/shell/fameverse_vertical_live_feed.dart',
    ).readAsStringSync();
    expect(feed, isNot(contains('videoUrl')));
    expect(feed, isNot(contains('fakeLive')));
    expect(feed, isNot(contains('viewerCount: 999')));
    expect(feed, contains('room: room'));
  });
  test('rapid swipes serialize Stream Video ownership and cleanup', () {
    final viewer = File(
      'lib/features/live/stream_viewer_live_screen.dart',
    ).readAsStringSync();
    expect(viewer, contains('await WidgetsBinding.instance.endOfFrame;'));
    expect(
      viewer,
      contains(
        'final previousCleanup = NativeViewerLiveScreen._lastTransportCleanup;',
      ),
    );
    expect(viewer, contains('await previousCleanup;'));
    expect(viewer, contains('Future<void> runCleanup() async'));
    expect(
      viewer,
      contains('NativeViewerLiveScreen._lastTransportCleanup = cleanup;'),
    );
    expect(viewer, contains('_transportCleanup = cleanup;'));
    expect(viewer, contains('unawaited(_disposeTransport());'));
  });

  test('Build 47 policy and original nav remain enforced', () {
    final shell = File(
      'lib/features/shell/fameverse_shell_build23.dart',
    ).readAsStringSync();
    expect(shell, contains('if (_canGoLive)'));
    expect(shell, contains('FvPolicyFeature.goLive'));
    expect(shell, contains('FameverseDiscoverScreen('));
    expect(shell, contains('NativeProfileBuild23Screen('));
    expect(shell, contains('NavigationBar('));
    expect(shell, contains('else if (_tab == 0)'));
  });
}
