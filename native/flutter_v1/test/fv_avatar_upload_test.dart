import 'dart:typed_data';

import 'package:fameverse_live/data/fv_avatar_upload.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final jpeg = Uint8List.fromList([0xff, 0xd8, 0xff, 0xd9]);
  const owner = 'test-owner';

  test('replacements use fresh owner-scoped object names', () {
    final names = List.generate(
      100,
      (_) => FvAvatarUpload.prepare(userId: owner, bytes: jpeg).path,
    );
    expect(names.toSet(), hasLength(100));
    for (final name in names) {
      expect(name, matches(RegExp(r'^test-owner/avatar-[a-f0-9]{32}\.jpg$')));
    }
  });

  test('storage MIME type is derived from bytes', () {
    final png = Uint8List.fromList([137, 80, 78, 71, 13, 10, 26, 10]);
    final webp = Uint8List.fromList([
      82,
      73,
      70,
      70,
      0,
      0,
      0,
      0,
      87,
      69,
      66,
      80,
    ]);
    expect(
      FvAvatarUpload.prepare(userId: owner, bytes: jpeg).contentType,
      'image/jpeg',
    );
    expect(
      FvAvatarUpload.prepare(userId: owner, bytes: png).contentType,
      'image/png',
    );
    expect(
      FvAvatarUpload.prepare(userId: owner, bytes: webp).contentType,
      'image/webp',
    );
  });

  test('invalid or oversized data is rejected', () {
    for (final bytes in [
      Uint8List(0),
      Uint8List(FvAvatarUpload.maxBytes + 1),
      Uint8List.fromList([0, 1, 2, 3]),
    ]) {
      expect(
        () => FvAvatarUpload.prepare(userId: owner, bytes: bytes),
        throwsArgumentError,
      );
    }
  });

  test('path traversal is rejected', () {
    expect(
      () => FvAvatarUpload.prepare(userId: '../other', bytes: jpeg),
      throwsArgumentError,
    );
  });

  test('avatar changes reach only the matching account', () async {
    final update = FvAvatarChanges.forUser(owner).first;
    FvAvatarChanges.publish('other-user', 'wrong-url');
    FvAvatarChanges.publish(owner, 'new-url');
    expect(await update, 'new-url');
  });
}
