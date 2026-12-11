import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'profile_source.dart';

void main() {
  group('Build 27 baseline contract', () {
    test('owner opens personal Creator Studio with authoritative identity', () {
      final shell = File(
        'lib/features/shell/fameverse_shell_build23.dart',
      ).readAsStringSync();
      final profile = readProfileSource();

      expect(shell, contains('get_my_fameverse_identity'));
      expect(shell, contains('Future<void> _openCreatorStudio('));
      expect(shell, contains('_openPersonalCreatorStudio(currentProfile);'));
      expect(shell, isNot(contains('Build23OwnerControlCenterScreen(')));
      expect(
        profile,
        contains("label: isOwner ? 'My Creator Account' : 'Creator Studio'"),
      );
    });

    test('owner host gift tray stays on host Live', () {
      final wrapper = File(
        'lib/features/live/stream_owner_host_live_screen.dart',
      ).readAsStringSync();
      final host = File(
        'lib/features/live/stream_host_live_screen.dart',
      ).readAsStringSync();
      final liveExport = File(
        'lib/features/live/stream_live_screen.dart',
      ).readAsStringSync();

      final overlay = File(
        'lib/features/live/fv_owner_broadcast_overlay.dart',
      ).readAsStringSync();
      expect(overlay, contains("'owner-host-gift-button'"));
      expect(host, contains('showGiftActions: widget.onGiftPressed != null'));
      expect(wrapper, contains('onSend: null'));
      expect(wrapper, isNot(contains("'record_beta_gift'")));
      expect(
        liveExport,
        contains("export 'stream_owner_host_live_screen.dart';"),
      );
    });

    test('host Live End control preserves confirmation', () {
      final host = File(
        'lib/features/live/stream_host_live_screen.dart',
      ).readAsStringSync();

      final overlay = File(
        'lib/features/live/fv_owner_broadcast_overlay.dart',
      ).readAsStringSync();
      expect(overlay, contains("'native-end-live'"));
      expect(overlay, contains("isHost ? 'End live' : 'Leave live'"));
      expect(host, contains(': _confirmEndLive,'));
      expect(host, contains('Future<void> _confirmEndLive() async'));
      expect(host, isNot(contains('onPressed: _ending ? null : _endLive')));
      expect(host, contains('onClose: _ending || _confirmingEnd'));
    });

    test('branded splash stays visible for 2.5 seconds after first frame', () {
      final app = File('lib/app/fameverse_app.dart').readAsStringSync();

      expect(app, contains('WidgetsBinding.instance.addPostFrameCallback'));
      expect(app, contains('Duration(milliseconds: 2500)'));
      expect(app, contains('FameverseApp.splashKey'));
    });

    test('native iOS launch cannot regress to the white default', () {
      final applyBranding = File(
        'tool/apply_ios_branding.sh',
      ).readAsStringSync();
      final verifyBranding = File(
        'tool/verify_ios_branding.sh',
      ).readAsStringSync();

      expect(applyBranding, contains('FAMEVERSE_NATIVE_LAUNCH_DARK'));
      expect(
        applyBranding,
        contains(
          'red="0.01960784314" green="0.01960784314" blue="0.02745098039"',
        ),
      );
      expect(
        verifyBranding,
        contains('white native LaunchScreen background returned'),
      );
    });
  });
}
