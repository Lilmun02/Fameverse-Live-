import 'dart:async';
import 'dart:math';
import 'dart:typed_data';

/// Create a new owner-scoped storage object rather than overwriting one.
class FvAvatarUpload {
  const FvAvatarUpload._(this.path, this.contentType);

  final String path;
  final String contentType;

  static const maxBytes = 5 * 1024 * 1024;

  static FvAvatarUpload prepare({
    required String userId,
    required Uint8List bytes,
  }) {
    if (userId.isEmpty || userId.contains('/')) {
      throw ArgumentError('Invalid avatar owner');
    }
    if (bytes.isEmpty || bytes.length > maxBytes) {
      throw ArgumentError('Avatar must be 5 MB or smaller');
    }

    final String extension;
    final String contentType;
    if (_hasSignature(bytes, [0xff, 0xd8, 0xff])) {
      extension = 'jpg';
      contentType = 'image/jpeg';
    } else if (_hasSignature(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) {
      extension = 'png';
      contentType = 'image/png';
    } else if (_hasSignature(bytes, [82, 73, 70, 70]) &&
        _hasSignature(bytes, [87, 69, 66, 80], offset: 8)) {
      extension = 'webp';
      contentType = 'image/webp';
    } else {
      throw ArgumentError('Avatar must be JPG, PNG, or WEBP');
    }
    final random = Random.secure();
    final nonce = List.generate(
      16,
      (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
    ).join();
    return FvAvatarUpload._('$userId/avatar-$nonce.$extension', contentType);
  }

  static bool _hasSignature(
    Uint8List bytes,
    List<int> signature, {
    int offset = 0,
  }) {
    if (bytes.length < offset + signature.length) return false;
    for (var i = 0; i < signature.length; i++) {
      if (bytes[offset + i] != signature[i]) return false;
    }
    return true;
  }
}

/// Publish only persisted avatar changes to the matching open profile editor.
class FvAvatarChanges {
  static final _controller =
      StreamController<({String userId, String? url})>.broadcast();

  static Stream<String?> forUser(String userId) {
    return _controller.stream
        .where((change) => change.userId == userId)
        .map((change) => change.url);
  }

  static void publish(String userId, String? url) {
    _controller.add((userId: userId, url: url));
  }
}
