import 'dart:math';
import 'dart:typed_data';

/// Avatar uploads use new owner-scoped object names instead of storage upsert.
/// The existing INSERT policy permits this without granting SELECT or UPDATE.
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
    bool startsWith(List<int> signature, [int offset = 0]) {
      if (bytes.length < offset + signature.length) return false;
      for (var i = 0; i < signature.length; i++) {
        if (bytes[offset + i] != signature[i]) return false;
      }
      return true;
    }

    final (extension, contentType) = switch (true) {
      _ when startsWith([0xff, 0xd8, 0xff]) => ('jpg', 'image/jpeg'),
      _ when startsWith([137, 80, 78, 71, 13, 10, 26, 10]) => (
        'png',
        'image/png',
      ),
      _ when startsWith([82, 73, 70, 70]) &&
          startsWith([87, 69, 66, 80], 8) =>
        ('webp', 'image/webp'),
      _ => throw ArgumentError('Avatar must be JPG, PNG, or WEBP'),
    };
    final random = Random.secure();
    final nonce = List.generate(
      16,
      (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
    ).join();
    return FvAvatarUpload._('$userId/avatar-$nonce.$extension', contentType);
  }
}
