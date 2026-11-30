import 'dart:async';

import 'package:fameverse_live/data/private_ota_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shorebird_code_push/shorebird_code_push.dart';

class _Updater implements ShorebirdUpdater {
  final pending = Completer<void>();
  int downloads = 0;

  @override
  bool get isAvailable => true;

  @override
  Future<UpdateStatus> checkForUpdate({UpdateTrack? track}) async {
    expect(track, UpdateTrack.staging);
    return pending.isCompleted
        ? UpdateStatus.restartRequired
        : UpdateStatus.outdated;
  }

  @override
  Future<void> update({UpdateTrack? track}) async {
    expect(track, UpdateTrack.staging);
    downloads++;
    await pending.future;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StalledUpdater extends _Updater {
  @override
  Future<UpdateStatus> checkForUpdate({UpdateTrack? track}) {
    expect(track, UpdateTrack.staging);
    return Completer<UpdateStatus>().future;
  }
}

void main() {
  testWidgets('stalled status check times out and releases lock', (tester) async {
    final updater = _StalledUpdater();
    final service = PrivateOtaService(updater: updater);
    final result = expectLater(
      service.download(canUpdate: () => true),
      throwsA(isA<TimeoutException>()),
    );
    await tester.pump(const Duration(seconds: 15));
    await result;
    expect(service.isBusy, isFalse);
    expect(updater.downloads, 0);
  });

  test('unsafe update never downloads a patch', () async {
    final updater = _Updater();
    final service = PrivateOtaService(updater: updater);
    await expectLater(
      service.download(canUpdate: () => false),
      throwsStateError,
    );
    expect(updater.downloads, 0);
  });

  test('duplicate update is rejected while download is pending', () async {
    final updater = _Updater();
    final service = PrivateOtaService(updater: updater);
    final first = service.download(canUpdate: () => true);
    await expectLater(
      service.download(canUpdate: () => true),
      throwsStateError,
    );
    updater.pending.complete();
    expect(await first, UpdateStatus.restartRequired);
    expect(updater.downloads, 1);
    expect(service.isBusy, isFalse);
  });
}
