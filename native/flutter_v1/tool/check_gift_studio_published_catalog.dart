import 'dart:io';

// The check runs standalone without package resolution.
// ignore: avoid_relative_lib_imports
import '../lib/data/gift_studio_published_catalog.dart';

Map<String, Object?> row([Map<String, Object?> changes = const {}]) => {
  'id': 'winter-dragon',
  'name': 'Winter Dragon',
  'category': 'fameverse',
  'coinPrice': 1000,
  'sortOrder': 2,
  'durationMs': 6000,
  'videoPath': 'gift-studio/pub/r4/winter-dragon.mp4',
  'thumbnailPath': 'gift-studio/pub/r4/winter-dragon.webp',
  'kind': 'h264_yuv420p_bt709_mp4',
  'audioTracks': 1,
  ...changes,
};

Map<String, Object?> snapshot(List<Object?> entries) => {
  'schema': 1,
  'audience': 'public',
  'revision': 'r4',
  'gifts': entries,
};

GiftStudioPublishedCatalog parse(Object? payload) =>
    GiftStudioPublishedCatalog.parse(
      payload,
      approvedMediaOrigin: Uri.parse('https://media.example.test'),
      reservedGiftIds: const {'rose'},
    );

void check(bool pass, String message) {
  if (!pass) throw StateError(message);
}

void rejects(Object? payload) {
  try {
    parse(payload);
  } on FormatException {
    return;
  }
  throw StateError('Invalid catalog accepted: $payload');
}

Future<void> main() async {
  final catalog = parse(
    snapshot([
      row(),
      row({
        'id': 'winter-star',
        'sortOrder': 1,
        'videoPath': 'gift-studio/pub/r4/winter-star.mp4',
        'thumbnailPath': 'gift-studio/pub/r4/winter-star.webp',
      }),
    ]),
  );
  check(
    catalog.gifts.map((gift) => gift.id).join(',') ==
        'winter-star,winter-dragon',
    'Published ordering',
  );
  final gift = catalog.resolveReceipt(revision: 'r4', giftId: 'winter-dragon');
  check(
    gift?.video.toString() ==
        'https://media.example.test/gift-studio/pub/r4/winter-dragon.mp4',
    'Approved origin and revision path',
  );
  check(gift?.mediaDuration == const Duration(seconds: 6), 'Natural duration');
  check(gift?.coinPrice == 1000, 'Price preserved');
  for (final (revision, id) in [
    ('r3', 'winter-dragon'),
    ('r4', 'unknown'),
    ('r4', 'rose'),
  ]) {
    check(
      catalog.resolveReceipt(revision: revision, giftId: id) == null,
      'Unbound receipt',
    );
  }
  final variants = [
    {'draft': true},
    {'audience': 'private'},
    {'kind': 'vp9_webm'},
    {'audioTracks': 2},
    {'audioPath': 'gift-studio/pub/r4/sound.mp3'},
    {'videoPath': 'https://private.example.test/dragon.mp4'},
    {'videoPath': 'gift-studio/pub/r3/winter-dragon.mp4'},
    {'videoPath': 'gift-studio/pub/r4/winter-dragon.mp4?token=private'},
    {'thumbnailPath': 'gift-studio/pub/r4/../winter-dragon.webp'},
    {'id': 'rose'},
    {'coinPrice': 99},
    {'durationMs': 31000},
  ];
  for (final variant in variants) {
    rejects(snapshot([row(variant)]));
  }
  rejects(snapshot([row(), row()]));
  rejects({
    ...snapshot([row()]),
    'audience': 'private',
  });
  final reader = GiftStudioPublishedCatalogReader(
    approvedMediaOrigin: Uri.parse('https://media.example.test'),
    reservedGiftIds: const {'rose'},
    readApprovedSnapshot: () async => snapshot([row()]),
  );
  check(
    (await reader.load()).gifts.single.id == 'winter-dragon',
    'Published read',
  );
  final offline = GiftStudioPublishedCatalogReader(
    approvedMediaOrigin: Uri.parse('https://media.example.test'),
    reservedGiftIds: const {'rose'},
    readApprovedSnapshot: () async => throw StateError('offline'),
  );
  try {
    await offline.load();
    throw StateError('Offline read returned a catalog');
  } on StateError catch (error) {
    check(error.message == 'offline', 'Failed read propagated');
  }
  stdout.writeln('PASS: native published Gift Studio catalog contract');
}
