import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';

import '../../data/fameverse_backend.dart';
import '../../data/fv_avatar_upload.dart';

/// Preview only valid local bytes. Persist with the existing owner-scoped upload.
Future<FvProfile?> pickAndUploadProfilePhoto({
  required FameverseBackend backend,
  required String userId,
  required bool Function(Uint8List bytes) onPreview,
}) async {
  final picked = await ImagePicker().pickImage(
    source: ImageSource.gallery,
    imageQuality: 85,
    maxWidth: 1024,
    maxHeight: 1024,
  );
  if (picked == null) return null;
  final bytes = await picked.readAsBytes();
  final upload = FvAvatarUpload.prepare(userId: userId, bytes: bytes);
  if (!onPreview(bytes)) return null;
  return backend.uploadProfileAvatar(
    userId: userId,
    bytes: bytes,
    extension: upload.path.split('.').last,
    contentType: upload.contentType,
  );
}
