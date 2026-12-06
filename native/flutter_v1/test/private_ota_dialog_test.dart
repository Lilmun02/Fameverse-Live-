import 'dart:async';

import 'package:fameverse_live/data/private_ota_dialog.dart';
import 'package:fameverse_live/data/private_ota_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shorebird_code_push/shorebird_code_push.dart';

class _Updater implements ShorebirdUpdater {
  final pendingCheck = Completer<UpdateStatus>();
  int downloads = 0;

  @override
  bool get isAvailable => true;

  @override
  Future<UpdateStatus> checkForUpdate({UpdateTrack? track}) {
    expect(track, UpdateTrack.staging);
    return pendingCheck.future;
  }

  @override
  Future<void> update({UpdateTrack? track}) async {
    downloads++;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _RetryUpdater implements ShorebirdUpdater {
  _RetryUpdater(this.firstStatus, {this.failFirst = false});

  final UpdateStatus firstStatus;
  final bool failFirst;
  int checks = 0;

  @override
  bool get isAvailable => true;

  @override
  Future<UpdateStatus> checkForUpdate({UpdateTrack? track}) async {
    expect(track, UpdateTrack.staging);
    checks++;
    if (checks == 1) {
      if (failFirst) throw StateError('Temporary connection failure');
      return firstStatus;
    }
    return UpdateStatus.outdated;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _DeferredUpdater implements ShorebirdUpdater {
  _DeferredUpdater({required this.pauseBeforeDownload});

  final bool pauseBeforeDownload;
  final secondCheck = Completer<UpdateStatus>();
  final pendingDownload = Completer<void>();
  int checks = 0;
  int downloads = 0;

  @override
  bool get isAvailable => true;

  @override
  Future<UpdateStatus> checkForUpdate({UpdateTrack? track}) async {
    expect(track, UpdateTrack.staging);
    checks++;
    if (checks == 2 && pauseBeforeDownload) return secondCheck.future;
    return checks > 2 ? UpdateStatus.restartRequired : UpdateStatus.outdated;
  }

  @override
  Future<void> update({UpdateTrack? track}) async {
    expect(track, UpdateTrack.staging);
    downloads++;
    await pendingDownload.future;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _mount(
  WidgetTester tester,
  Future<void> Function(BuildContext context) start,
) async {
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  await tester.pumpWidget(
    MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () => unawaited(start(context)),
            child: const Text('Start QA lookup'),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('Start QA lookup'));
}

void main() {
  for (final initial in [UpdateStatus.upToDate, UpdateStatus.unavailable]) {
    testWidgets('retries a transient startup result: $initial', (tester) async {
      final updater = _RetryUpdater(initial);
      await _mount(
        tester,
        (context) => showPrivateOtaDialog(
          context,
          service: PrivateOtaService(updater: updater),
          canUpdate: () => true,
        ),
      );
      await tester.pump();
      expect(updater.checks, 1);
      await tester.pump(const Duration(milliseconds: 750));
      await tester.pumpAndSettle();
      expect(updater.checks, 2);
      expect(find.text('Update available'), findsOneWidget);
      await tester.tap(find.text('Later'));
      await tester.pumpAndSettle();
    });
  }

  testWidgets('retries a failed startup request', (tester) async {
    final updater = _RetryUpdater(UpdateStatus.unavailable, failFirst: true);
    await _mount(
      tester,
      (context) => showPrivateOtaDialog(
        context,
        service: PrivateOtaService(updater: updater),
        canUpdate: () => true,
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 750));
    await tester.pumpAndSettle();
    expect(updater.checks, 2);
    expect(find.text('Update available'), findsOneWidget);
    await tester.tap(find.text('Later'));
    await tester.pumpAndSettle();
  });

  testWidgets('foreground loss cancels the scheduled startup retry', (
    tester,
  ) async {
    final updater = _RetryUpdater(UpdateStatus.upToDate);
    await _mount(
      tester,
      (context) => showPrivateOtaDialog(
        context,
        service: PrivateOtaService(updater: updater),
        canUpdate: () => true,
      ),
    );
    await tester.pump();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(const Duration(milliseconds: 750));
    await tester.pumpAndSettle();
    expect(updater.checks, 1);
    expect(find.text('Update available'), findsNothing);
  });

  testWidgets('a stalled check releases startup and ignores a late patch', (
    tester,
  ) async {
    final updater = _Updater();
    var lookupFinished = false;
    await _mount(tester, (context) async {
      await showPrivateOtaDialog(
        context,
        service: PrivateOtaService(updater: updater),
        canUpdate: () => true,
      );
      lookupFinished = true;
    });

    await tester.pump(const Duration(seconds: 3));
    expect(lookupFinished, isFalse);
    await tester.pump(const Duration(seconds: 2));
    final finishedAtDeadline = lookupFinished;

    // Always clear a pending fixture so the baseline reports the deadline
    // assertion rather than leaving a dialog open after the test.
    updater.pendingCheck.complete(UpdateStatus.outdated);
    await tester.pumpAndSettle();
    final lateDialogWasShown = find
        .text('Update available')
        .evaluate()
        .isNotEmpty;
    if (lateDialogWasShown) {
      await tester.tap(find.text('Later'));
      await tester.pumpAndSettle();
    }

    expect(finishedAtDeadline, isTrue);
    expect(lateDialogWasShown, isFalse);
    expect(updater.downloads, 0);
  });

  testWidgets(
    'a downloaded patch asks for a reopen without downloading again',
    (tester) async {
      final updater = _Updater();
      updater.pendingCheck.complete(UpdateStatus.restartRequired);
      var lookupFinished = false;
      await _mount(tester, (context) async {
        await showPrivateOtaDialog(
          context,
          service: PrivateOtaService(updater: updater),
          canUpdate: () => true,
        );
        lookupFinished = true;
      });

      await tester.pumpAndSettle();
      expect(
        find.text('Close and reopen Fameverse to activate the update.'),
        findsOneWidget,
      );
      expect(find.text('Update'), findsNothing);
      expect(lookupFinished, isFalse);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(lookupFinished, isTrue);
      expect(updater.downloads, 0);
    },
  );

  for (final pauseBeforeDownload in [true, false]) {
    testWidgets(
      'deferring a busy OTA check releases startup (before: $pauseBeforeDownload)',
      (tester) async {
        final updater = _DeferredUpdater(
          pauseBeforeDownload: pauseBeforeDownload,
        );
        final service = PrivateOtaService(updater: updater);
        var lookupFinished = false;
        await _mount(tester, (context) async {
          await showPrivateOtaDialog(
            context,
            service: service,
            canUpdate: () => true,
          );
          lookupFinished = true;
        });
        await tester.pumpAndSettle();
        await tester.tap(find.text('Update'));
        await tester.pump();
        expect(updater.downloads, pauseBeforeDownload ? 0 : 1);
        expect(service.isBusy, isTrue);
        expect(
          tester
              .widget<TextButton>(find.widgetWithText(TextButton, 'Update'))
              .onPressed,
          isNull,
        );
        await tester.tap(find.text('Continue without restarting'));
        await tester.pumpAndSettle();
        expect(lookupFinished, isTrue);

        updater.secondCheck.complete(UpdateStatus.outdated);
        updater.pendingDownload.complete();
        await tester.pumpAndSettle();
        expect(find.text('Update ready'), findsNothing);
        expect(updater.downloads, pauseBeforeDownload ? 0 : 1);
        expect(updater.checks, 2);
        expect(service.isBusy, isFalse);
      },
    );
  }

  testWidgets('an OTA result while inactive does not interrupt app startup', (
    tester,
  ) async {
    final updater = _Updater();
    var startupContinued = false;
    await _mount(tester, (context) async {
      await showPrivateOtaDialog(
        context,
        service: PrivateOtaService(updater: updater),
        canUpdate: () => true,
      );
      startupContinued = true;
    });
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    updater.pendingCheck.complete(UpdateStatus.outdated);
    await tester.pumpAndSettle();
    expect(startupContinued, isTrue);
    expect(find.text('Update available'), findsNothing);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  });

  testWidgets('a pending check cannot start a download after foreground loss', (
    tester,
  ) async {
    final updater = _DeferredUpdater(pauseBeforeDownload: true);
    await _mount(
      tester,
      (context) => showPrivateOtaDialog(
        context,
        service: PrivateOtaService(updater: updater),
        canUpdate: () => true,
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Update'));
    await tester.pump();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    updater.secondCheck.complete(UpdateStatus.outdated);
    await tester.pump();
    updater.pendingDownload.complete();
    await tester.pumpAndSettle();
    expect(updater.downloads, 0);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  });

  testWidgets(
    'resume does not revive a lookup from a prior foreground session',
    (tester) async {
      final updater = _Updater();
      var startupContinued = false;
      await _mount(tester, (context) async {
        await showPrivateOtaDialog(
          context,
          service: PrivateOtaService(updater: updater),
          canUpdate: () => true,
        );
        startupContinued = true;
      });
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);

      updater.pendingCheck.complete(UpdateStatus.outdated);
      await tester.pumpAndSettle();

      expect(find.text('Update available'), findsNothing);
      expect(startupContinued, isTrue);
      expect(updater.downloads, 0);
    },
  );

  testWidgets('resume cannot start an earlier pending download', (
    tester,
  ) async {
    final updater = _DeferredUpdater(pauseBeforeDownload: true);
    await _mount(
      tester,
      (context) => showPrivateOtaDialog(
        context,
        service: PrivateOtaService(updater: updater),
        canUpdate: () => true,
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Update'));
    await tester.pump();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);

    updater.secondCheck.complete(UpdateStatus.outdated);
    updater.pendingDownload.complete();
    await tester.pumpAndSettle();

    expect(updater.downloads, 0);
    expect(find.text('Update ready'), findsNothing);
  });

  testWidgets('safety becoming false during lookup prevents the prompt', (
    tester,
  ) async {
    final updater = _Updater();
    var safe = true;
    await _mount(
      tester,
      (context) => showPrivateOtaDialog(
        context,
        service: PrivateOtaService(updater: updater),
        canUpdate: () => safe,
      ),
    );

    safe = false;
    updater.pendingCheck.complete(UpdateStatus.outdated);
    await tester.pumpAndSettle();
    expect(find.text('Update available'), findsNothing);
    expect(updater.downloads, 0);
  });
}
