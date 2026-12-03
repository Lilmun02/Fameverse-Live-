import 'dart:async';

// ignore: depend_on_referenced_packages
import 'package:camera_platform_interface/camera_platform_interface.dart';
import 'package:fameverse_live/data/fameverse_backend.dart';
import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:fameverse_live/features/live/native_camera_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

class _DeniedCamera extends CameraPlatform {
  final created = <int>[];
  final disposed = <int>[];

  @override
  Future<List<CameraDescription>> availableCameras() async => const [
    CameraDescription(
      name: 'front',
      lensDirection: CameraLensDirection.front,
      sensorOrientation: 90,
    ),
  ];

  @override
  Stream<DeviceOrientationChangedEvent> onDeviceOrientationChanged() =>
      const Stream.empty();

  @override
  Future<int> createCameraWithSettings(
    CameraDescription cameraDescription,
    MediaSettings? mediaSettings,
  ) async {
    expect(mediaSettings?.enableAudio, isTrue);
    final id = created.length + 1;
    created.add(id);
    return id;
  }

  @override
  Stream<CameraInitializedEvent> onCameraInitialized(int cameraId) =>
      StreamController<CameraInitializedEvent>.broadcast().stream;

  @override
  Stream<CameraErrorEvent> onCameraError(int cameraId) =>
      StreamController<CameraErrorEvent>.broadcast().stream;

  @override
  Future<void> initializeCamera(
    int cameraId, {
    ImageFormatGroup imageFormatGroup = ImageFormatGroup.unknown,
  }) async {
    throw PlatformException(
      code: 'AudioAccessDenied',
      message: 'Permission denied',
    );
  }

  @override
  Future<void> dispose(int cameraId) async => disposed.add(cameraId);
}

class _Backend implements FameverseLiveBackend {
  int roomCalls = 0;

  @override
  Future<FvLiveDraft> loadLiveDraft(String userId) async =>
      const FvLiveDraft(title: 'Camera retry', goal: '', wishlistGiftIds: []);

  @override
  Future<void> saveLiveDraft({
    required String userId,
    required FvLiveDraft draft,
  }) async {}

  @override
  dynamic noSuchMethod(Invocation invocation) {
    if (invocation.memberName == #startLiveRoom) roomCalls++;
    return super.noSuchMethod(invocation);
  }
}

void main() {
  testWidgets('denied microphone probes are released before every retry', (
    tester,
  ) async {
    final original = CameraPlatform.instance;
    final camera = _DeniedCamera();
    CameraPlatform.instance = camera;
    addTearDown(() => CameraPlatform.instance = original);
    final backend = _Backend();

    tester.view.physicalSize = const Size(800, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: NativeCameraScreen(
          liveBackend: backend,
          identity: const FvIdentity(
            id: 'creator',
            email: 'fixture@example.test',
          ),
          profile: const FvProfile(
            id: 'creator',
            displayName: 'Creator',
            username: 'creator',
            bio: '',
            avatarUrl: null,
            createdAt: null,
          ),
          onLiveEnded: () async {},
        ),
      ),
    );
    await tester.pumpAndSettle();

    for (var attempt = 1; attempt <= 2; attempt++) {
      final go = find.byKey(const Key('native-go-live'));
      await tester.ensureVisible(go);
      await tester.tap(go);
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('confirm-go-live')));
      await tester.pumpAndSettle();

      expect(camera.created, List.generate(attempt, (i) => i + 1));
      expect(camera.disposed, camera.created);
      expect(
        find.textContaining('Camera or microphone permission is off'),
        findsOneWidget,
      );
      expect(backend.roomCalls, 0);
    }
  });
}
