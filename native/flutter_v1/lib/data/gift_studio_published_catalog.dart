// Staged native public-catalog boundary. This is deliberately separate from
// the legacy funded catalog, private previews, and live receipt authorization.
// Only an authenticated, server-controlled published read may feed the reader.
const _nativeKind = 'h264_yuv420p_bt709_mp4';
const _maxMediaMs = 30000;
const _minCinematicCoins = 100;
final _slug = RegExp(r'^[a-z0-9][a-z0-9_-]{0,63}$');
final _control = RegExp(r'[\x00-\x1f\x7f]');

class GiftStudioPublishedGift {
  const GiftStudioPublishedGift._({
    required this.id,
    required this.name,
    required this.category,
    required this.coinPrice,
    required this.sortOrder,
    required this.mediaDuration,
    required this.video,
    required this.thumbnail,
    required this.hasEmbeddedAudio,
  });

  final String id;
  final String name;
  final String category;
  final int coinPrice;
  final int sortOrder;

  /// Measured source duration, not an instruction to stretch or loop video.
  final Duration mediaDuration;
  final Uri video;
  final Uri thumbnail;
  final bool hasEmbeddedAudio;
}

class GiftStudioPublishedCatalog {
  GiftStudioPublishedCatalog._(
    this.revision,
    List<GiftStudioPublishedGift> gifts,
  ) : gifts = List.unmodifiable(gifts),
      _byId = Map.unmodifiable({for (final gift in gifts) gift.id: gift});

  final String revision;
  final List<GiftStudioPublishedGift> gifts;
  final Map<String, GiftStudioPublishedGift> _byId;

  /// Resolves media only after the existing authenticated receipt gate accepts
  /// an event. This does not authenticate a receipt or derive its sender.
  GiftStudioPublishedGift? resolveReceipt({
    required String revision,
    required String giftId,
  }) => this.revision == revision ? _byId[giftId] : null;

  static GiftStudioPublishedCatalog parse(
    Object? payload, {
    required Uri approvedMediaOrigin,
    required Set<String> reservedGiftIds,
  }) {
    _checkOrigin(approvedMediaOrigin);
    final data = _object(payload, const {
      'schema',
      'audience',
      'revision',
      'gifts',
    });
    final revision = _identifier(data['revision']);
    final entries = data['gifts'];
    if (data['schema'] is! int ||
        data['schema'] != 1 ||
        data['audience'] != 'public' ||
        entries is! List ||
        entries.length > 500) {
      throw const FormatException('Unsupported public Gift Studio catalog.');
    }
    final seen = <String>{...reservedGiftIds};
    final gifts =
        <GiftStudioPublishedGift>[
          for (final entry in entries)
            _parseGift(entry, revision, approvedMediaOrigin, seen),
        ]..sort((left, right) {
          final order = left.sortOrder.compareTo(right.sortOrder);
          return order == 0 ? left.id.compareTo(right.id) : order;
        });
    return GiftStudioPublishedCatalog._(revision, gifts);
  }
}

class GiftStudioPublishedCatalogReader {
  GiftStudioPublishedCatalogReader({
    required Uri approvedMediaOrigin,
    required Set<String> reservedGiftIds,
    required Future<Object?> Function() readApprovedSnapshot,
  }) : _origin = approvedMediaOrigin,
       _reservedIds = Set.unmodifiable(reservedGiftIds),
       _read = readApprovedSnapshot;

  final Uri _origin;
  final Set<String> _reservedIds;
  final Future<Object?> Function() _read;

  /// No cached or private fallback after a missing or malformed public read.
  Future<GiftStudioPublishedCatalog> load() async =>
      GiftStudioPublishedCatalog.parse(
        await _read(),
        approvedMediaOrigin: _origin,
        reservedGiftIds: _reservedIds,
      );
}

GiftStudioPublishedGift _parseGift(
  Object? entry,
  String revision,
  Uri origin,
  Set<String> seen,
) {
  final row = _object(entry, const {
    'id',
    'name',
    'category',
    'coinPrice',
    'sortOrder',
    'durationMs',
    'videoPath',
    'thumbnailPath',
    'kind',
    'audioTracks',
  });
  final id = _identifier(row['id']);
  final name = row['name'];
  final price = row['coinPrice'];
  final order = row['sortOrder'];
  final sourceMs = row['durationMs'];
  final tracks = row['audioTracks'];
  if (!seen.add(id) ||
      name is! String ||
      name.isEmpty ||
      name != name.trim() ||
      name.length > 80 ||
      _control.hasMatch(name) ||
      price is! int ||
      price < _minCinematicCoins ||
      price > 2147483647 ||
      order is! int ||
      order < 0 ||
      order > 2147483647 ||
      sourceMs is! int ||
      sourceMs <= 0 ||
      sourceMs > _maxMediaMs ||
      tracks is! int ||
      (tracks != 0 && tracks != 1) ||
      row['kind'] != _nativeKind) {
    throw const FormatException('Unsupported published Gift Studio gift.');
  }
  final prefix = 'gift-studio/pub/$revision/$id';
  return GiftStudioPublishedGift._(
    id: id,
    name: name,
    category: _identifier(row['category']),
    coinPrice: price,
    sortOrder: order,
    mediaDuration: Duration(milliseconds: sourceMs),
    video: _asset(origin, row['videoPath'], <String>['$prefix.mp4']),
    thumbnail: _asset(origin, row['thumbnailPath'], <String>[
      '$prefix.webp',
      '$prefix.png',
      '$prefix.jpg',
    ]),
    hasEmbeddedAudio: tracks == 1,
  );
}

Map<Object?, Object?> _object(Object? value, Set<String> fields) {
  if (value is! Map ||
      value.length != fields.length ||
      !value.keys.every(fields.contains)) {
    throw const FormatException('Unexpected published catalog fields.');
  }
  return value.cast<Object?, Object?>();
}

String _identifier(Object? value) {
  if (value is! String || !_slug.hasMatch(value) || value.trim() != value) {
    throw const FormatException('Invalid published catalog identifier.');
  }
  return value;
}

void _checkOrigin(Uri origin) {
  if (origin.scheme != 'https' ||
      !origin.hasAuthority ||
      origin.host.isEmpty ||
      origin.userInfo.isNotEmpty ||
      origin.hasPort ||
      origin.hasQuery ||
      origin.hasFragment ||
      (origin.path.isNotEmpty && origin.path != '/')) {
    throw ArgumentError.value(
      origin,
      'approvedMediaOrigin',
      'Expected HTTPS origin',
    );
  }
}

Uri _asset(Uri origin, Object? path, List<String> allowed) {
  if (path is! String || !allowed.contains(path)) {
    throw const FormatException('Media is not a revision-pinned public asset.');
  }
  return origin.replace(path: '/$path');
}
