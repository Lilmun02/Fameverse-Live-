import 'dart:io';

import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  group('Live gifting and owner payout repair', () {
    test('gift tray stays reduced to five human-sized categories', () {
      final tray = File(
        'lib/features/live/native_live_components.dart',
      ).readAsStringSync();
      for (final value in <String>[
        "('trending', 'Trending')",
        "('support', 'Support')",
        "('fun', 'Fun')",
        "('luxury', 'Luxury')",
        "('fameverse', 'Fameverse')",
      ]) {
        expect(tray, contains(value));
      }
      expect(tray, isNot(contains("('classic', 'Classic')")));
      expect(tray, isNot(contains("('sports', 'Sports')")));
      expect(
        tray,
        contains('final sent = await widget.onSend(gift, quantity);'),
      );
      expect(tray, contains('if (sent) {'));
      expect(tray, contains('setState(() => _sending = false);'));
    });

    test('owner-retired Fame Burst cannot return to the native catalog', () {
      final backend = File(
        'lib/data/fameverse_live_backend.dart',
      ).readAsStringSync();
      final tray = File(
        'lib/features/live/native_live_components.dart',
      ).readAsStringSync();
      expect(backend, isNot(contains("id: 'fame-burst'")));
      expect(tray, isNot(contains("'fame-burst',")));
      expect(fvGiftById('fame-burst'), isNull);
    });

    test('retired gift is rejected before either native RPC', () async {
      final client = SupabaseClient('https://example.invalid', 'test-key');
      addTearDown(client.dispose);
      final backend = SupabaseFameverseLiveBackend(client);
      final retired = throwsA(
        isA<StateError>().having(
          (error) => error.message,
          'message',
          'gift-retired',
        ),
      );
      await expectLater(
        backend.recordGift(roomId: 'room', giftId: 'fame-burst', quantity: 1),
        retired,
      );
      await expectLater(
        backend.recordGiftToCohost(
          roomId: 'room',
          giftId: 'fame-burst',
          quantity: 1,
          cohostUserId: 'cohost',
        ),
        retired,
      );
    });

    test('retired gift variants are rejected before either RPC', () async {
      final client = SupabaseClient('https://example.invalid', 'test-key');
      addTearDown(client.dispose);
      final backend = SupabaseFameverseLiveBackend(client);
      final retired = throwsA(isA<StateError>().having(
        (error) => error.message, 'message', 'gift-retired',
      ));
      for (final id in [' FAME-BURST ', 'Fame-Burst', 'fame-burst ']) {
        await expectLater(
          backend.recordGift(roomId: 'room', giftId: id, quantity: 1),
          retired,
        );
        await expectLater(
          backend.recordGiftToCohost(
            roomId: 'room', giftId: id, quantity: 1, cohostUserId: 'cohost',
          ),
          retired,
        );
      }
    });

    test('Abyssal Leviathan stays wired as the 5000 coin cinematic gift', () {
      final backend = File(
        'lib/data/fameverse_live_backend.dart',
      ).readAsStringSync();
      expect(backend, contains("id: 'abyssal-leviathan'"));
      expect(backend, contains("label: 'Abyssal Leviathan'"));
      expect(backend, contains('cost: 5000'));
      expect(
        backend,
        contains(
          'https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/ee94db8e-08fe-4028-a641-47e8b0dc3b89.mp4',
        ),
      );
      final start = backend.indexOf("id: 'abyssal-leviathan'");
      final end = backend.indexOf('),', start);
      expect(start, greaterThanOrEqualTo(0));
      expect(end, greaterThan(start));
      expect(backend.substring(start, end), contains('cinematic: true'));
    });

    test('viewer gifting is not owner-refill gated', () {
      final viewer = File(
        'lib/features/live/stream_viewer_live_screen.dart',
      ).readAsStringSync();
      expect(viewer, contains("Key('viewer-gift-button')"));
      expect(viewer, isNot(contains("if (_canRefill) ...[")));
      expect(viewer, contains('canRefill: _canRefill'));
    });

    test(
      'host owner gift control lives in the composer and wrapper has no floater',
      () {
        final host = File(
          'lib/features/live/stream_host_live_screen.dart',
        ).readAsStringSync();
        final wrapper = File(
          'lib/features/live/stream_owner_host_live_screen.dart',
        ).readAsStringSync();
        expect(host, contains("Key('owner-host-gift-button')"));
        expect(host, contains('onGiftPressed'));
        expect(wrapper, contains('onGiftPressed: _qaGiftAllowed'));
        expect(
          wrapper,
          isNot(contains('bottom: MediaQuery.paddingOf(context).bottom + 78')),
        );
      },
    );

    test(
      'gift playback is completion-driven instead of fixed 6.8 second chopping',
      () {
        final tray = File(
          'lib/features/live/native_live_components.dart',
        ).readAsStringSync();
        final host = File(
          'lib/features/live/stream_host_live_screen.dart',
        ).readAsStringSync();
        final viewer = File(
          'lib/features/live/stream_viewer_live_screen.dart',
        ).readAsStringSync();
        expect(tray, contains('onFinished'));
        expect(
          host,
          contains(
            'onFinished: () => _playNextGift(expectedSerial: playbackSerial)',
          ),
        );
        expect(
          viewer,
          contains('_playNextGift(expectedSerial: playbackSerial)'),
        );
        expect(host, isNot(contains('6800')));
        expect(viewer, isNot(contains('6800')));
      },
    );

    test(
      'cinematic gifts retry real media and never fake-fallback to emoji',
      () {
        final tray = File(
          'lib/features/live/native_live_components.dart',
        ).readAsStringSync();

        expect(tray, contains('for (var attempt = 0; attempt < 2; attempt++)'));
        expect(tray, contains("timeout(const Duration(seconds: 10))"));
        expect(
          tray,
          contains('Preparing the original premium gift animation.'),
        );
        expect(tray, contains('will not replace its animation with an emoji'));
        expect(tray, contains('cinematic-gift-media-failed-'));
        expect(tray, contains('cinematic-gift-media-loading-'));
      },
    );

    test('cinematic gifts render the entire asset with no title overlay', () {
      final overlay = File(
        'lib/features/live/native_live_components.dart',
      ).readAsStringSync();
      final preview = File(
        'lib/features/live/native_gift_visual.dart',
      ).readAsStringSync();

      expect(overlay, contains('fit: BoxFit.contain'));
      expect(preview, contains('fit: BoxFit.contain'));
      expect(overlay, contains('rawMs.clamp(1500, 60000).toInt()'));
      expect(overlay, isNot(contains("width: size.width * .96")));
      final cinematicStart = overlay.indexOf(
        "key: Key('cinematic-gift-presentation-",
      );
      final loadingStart = overlay.indexOf("key: Key(", cinematicStart + 1);
      expect(cinematicStart, greaterThanOrEqualTo(0));
      expect(loadingStart, greaterThan(cinematicStart));
      final cinematic = overlay.substring(cinematicStart, loadingStart);
      expect(cinematic, isNot(contains('playback.gift.label')));
      expect(cinematic, isNot(contains('playback.sender')));
    });

    test('native live controls survive optional data refresh failures', () {
      final host = File(
        'lib/features/live/stream_host_live_screen.dart',
      ).readAsStringSync();
      final viewer = File(
        'lib/features/live/stream_viewer_live_screen.dart',
      ).readAsStringSync();
      final ownerHost = File(
        'lib/features/live/stream_owner_host_live_screen.dart',
      ).readAsStringSync();

      expect(viewer, isNot(contains('Future.wait<dynamic>([')));
      expect(viewer, contains('unawaited(_hydrateViewerState())'));
      expect(viewer, contains('_walletReady = true;'));
      expect(ownerHost, isNot(contains('Future.wait<dynamic>([')));
      expect(ownerHost, contains('setState(() => _qaGiftAllowed = true)'));
      expect(host, contains("setState(() => _connecting = false)"));
      expect(host, contains('loadGifterStats'));
      expect(host, contains('loadTapTotal'));
    });

    test('native livestream audio uses high quality voice configuration', () {
      final host = File(
        'lib/features/live/stream_host_live_screen.dart',
      ).readAsStringSync();
      final viewer = File(
        'lib/features/live/stream_viewer_live_screen.dart',
      ).readAsStringSync();

      expect(host, contains('SfuAudioBitrateProfile.voiceHighQuality'));
      expect(host, contains('AudioConfigurationPolicy.broadcaster()'));
      expect(viewer, contains('SfuAudioBitrateProfile.voiceHighQuality'));
      expect(viewer, contains('AudioConfigurationPolicy.viewer()'));
      expect(host.toLowerCase(), isNot(contains('safari')));
      expect(viewer.toLowerCase(), isNot(contains('safari')));
    });

    test(
      'recorded gifts do not become failed sends when broadcast sync hiccups',
      () {
        final backend = File(
          'lib/data/fameverse_live_backend.dart',
        ).readAsStringSync();
        final viewer = File(
          'lib/features/live/stream_viewer_live_screen.dart',
        ).readAsStringSync();
        final ownerHost = File(
          'lib/features/live/stream_owner_host_live_screen.dart',
        ).readAsStringSync();

        expect(
          backend,
          contains('RealtimeChannelConfig(ack: true, self: false)'),
        );
        expect(viewer, contains('_broadcastGiftReceipt'));
        expect(
          viewer,
          contains('for (var attempt = 0; attempt < 3; attempt += 1)'),
        );
        expect(ownerHost, contains('_broadcastQaGiftReceipt'));
        expect(
          ownerHost,
          contains('for (var attempt = 0; attempt < 3; attempt += 1)'),
        );
      },
    );

    test(
      'owner payout review submits and syncs through PayPal provider functions',
      () {
        final owner = File(
          'lib/features/profile/owner_control_center_build23.dart',
        ).readAsStringSync();
        expect(owner, contains('get_creator_payout_moderation_queue'));
        expect(owner, contains('review_creator_payout'));
        expect(owner, contains("'process-creator-payout'"));
        expect(owner, contains("'sync-creator-payout'"));
        expect(owner, contains("'expected_environment': 'sandbox'"));
        expect(owner, contains("Key('owner-payout-approve')"));
        expect(owner, contains("Text('Send with PayPal sandbox')"));
        expect(owner, contains("Key('owner-payout-sync-provider')"));
        expect(owner, isNot(contains("Key('owner-payout-mark-paid')")));
      },
    );

    test('owner can review pending creator verification before payout QA', () {
      final owner = File(
        'lib/features/profile/owner_control_center_build23.dart',
      ).readAsStringSync();
      expect(owner, contains('get_creator_verification_moderation_queue'));
      expect(owner, contains('review_creator_verification'));
      expect(owner, contains("Key('owner-verification-approve')"));
      expect(owner, contains("Key('owner-verification-needs-info')"));
      expect(owner, contains("Key('owner-verification-reject')"));
    });

    test('owner action cards are tappable across the entire card surface', () {
      final owner = File(
        'lib/features/profile/owner_control_center_build23.dart',
      ).readAsStringSync();
      final actionStart = owner.indexOf(
        'class _Action extends StatelessWidget',
      );
      final noticeStart = owner.indexOf(
        'class _Notice extends StatelessWidget',
      );
      expect(actionStart, greaterThanOrEqualTo(0));
      expect(noticeStart, greaterThan(actionStart));
      final action = owner.substring(actionStart, noticeStart);
      expect(action, contains('return InkWell('));
      expect(action, contains('onTap: onTap'));
      expect(action, contains('borderRadius: BorderRadius.circular(18)'));
    });
  });
}
