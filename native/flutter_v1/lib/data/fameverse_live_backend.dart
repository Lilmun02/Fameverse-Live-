import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'fameverse_backend.dart';

class FvLiveCredentials {
  const FvLiveCredentials({
    required this.apiKey,
    required this.userToken,
    required this.userId,
    required this.callId,
  });

  final String apiKey;
  final String userToken;
  final String userId;
  final String callId;
}

class FvGiftDefinition {
  const FvGiftDefinition({
    required this.id,
    required this.label,
    required this.cost,
    required this.category,
    this.emoji,
    this.activityEmoji,
    this.videoUrl,
    this.cinematic = false,
  });

  final String id;
  final String label;
  final int cost;
  final String category;
  final String? emoji;
  final String? activityEmoji;
  final String? videoUrl;
  final bool cinematic;

  String get symbol => activityEmoji ?? emoji ?? '✦';
}

// Lightweight gifts intentionally stay below 100 coins and do not carry
// cinematic video/audio. Premium Fameverse gifts remain visually distinct.
const fvGiftCatalog = <FvGiftDefinition>[
  FvGiftDefinition(
    id: 'rose',
    label: 'Rose',
    cost: 1,
    category: 'classic',
    emoji: '🌹',
  ),
  FvGiftDefinition(
    id: 'heart',
    label: 'Heart',
    cost: 1,
    category: 'classic',
    emoji: '💜',
  ),
  FvGiftDefinition(
    id: 'fire',
    label: 'Fire',
    cost: 1,
    category: 'classic',
    emoji: '🔥',
  ),
  FvGiftDefinition(
    id: 'star',
    label: 'Star',
    cost: 1,
    category: 'classic',
    emoji: '⭐',
  ),
  FvGiftDefinition(
    id: 'crown',
    label: 'Crown',
    cost: 1,
    category: 'classic',
    emoji: '👑',
  ),
  FvGiftDefinition(
    id: 'sparkle',
    label: 'Sparkle',
    cost: 2,
    category: 'reactions',
    emoji: '✨',
  ),
  FvGiftDefinition(
    id: 'clap',
    label: 'Clap',
    cost: 2,
    category: 'reactions',
    emoji: '👏',
  ),
  FvGiftDefinition(
    id: 'smile',
    label: 'Smile',
    cost: 2,
    category: 'reactions',
    emoji: '😊',
  ),
  FvGiftDefinition(
    id: 'cool',
    label: 'Cool',
    cost: 3,
    category: 'reactions',
    emoji: '😎',
  ),
  FvGiftDefinition(
    id: 'laugh',
    label: 'Laugh',
    cost: 3,
    category: 'reactions',
    emoji: '😂',
  ),
  FvGiftDefinition(
    id: 'party',
    label: 'Party',
    cost: 3,
    category: 'reactions',
    emoji: '🎉',
  ),
  FvGiftDefinition(
    id: 'coffee',
    label: 'Coffee',
    cost: 5,
    category: 'snacks',
    emoji: '☕',
  ),
  FvGiftDefinition(
    id: 'cookie',
    label: 'Cookie',
    cost: 5,
    category: 'snacks',
    emoji: '🍪',
  ),
  FvGiftDefinition(
    id: 'cupcake',
    label: 'Cupcake',
    cost: 5,
    category: 'snacks',
    emoji: '🧁',
  ),
  FvGiftDefinition(
    id: 'donut',
    label: 'Donut',
    cost: 5,
    category: 'snacks',
    emoji: '🍩',
  ),
  FvGiftDefinition(
    id: 'pizza',
    label: 'Pizza',
    cost: 5,
    category: 'snacks',
    emoji: '🍕',
  ),
  FvGiftDefinition(
    id: 'taco',
    label: 'Taco',
    cost: 5,
    category: 'snacks',
    emoji: '🌮',
  ),
  FvGiftDefinition(
    id: 'popcorn',
    label: 'Popcorn',
    cost: 5,
    category: 'snacks',
    emoji: '🍿',
  ),
  FvGiftDefinition(
    id: 'strawberry',
    label: 'Strawberry',
    cost: 5,
    category: 'snacks',
    emoji: '🍓',
  ),
  FvGiftDefinition(
    id: 'cherry',
    label: 'Cherries',
    cost: 5,
    category: 'snacks',
    emoji: '🍒',
  ),
  FvGiftDefinition(
    id: 'sunflower',
    label: 'Sunflower',
    cost: 7,
    category: 'flowers',
    emoji: '🌻',
  ),
  FvGiftDefinition(
    id: 'tulip',
    label: 'Tulip',
    cost: 7,
    category: 'flowers',
    emoji: '🌷',
  ),
  FvGiftDefinition(
    id: 'bouquet',
    label: 'Bouquet',
    cost: 10,
    category: 'flowers',
    emoji: '💐',
  ),
  FvGiftDefinition(
    id: 'balloon',
    label: 'Balloon',
    cost: 10,
    category: 'celebrate',
    emoji: '🎈',
  ),
  FvGiftDefinition(
    id: 'confetti',
    label: 'Confetti',
    cost: 10,
    category: 'celebrate',
    emoji: '🎊',
  ),
  FvGiftDefinition(
    id: 'music',
    label: 'Music',
    cost: 10,
    category: 'creator',
    emoji: '🎵',
  ),
  FvGiftDefinition(
    id: 'headphones',
    label: 'Headphones',
    cost: 12,
    category: 'creator',
    emoji: '🎧',
  ),
  FvGiftDefinition(
    id: 'microphone',
    label: 'Microphone',
    cost: 12,
    category: 'creator',
    emoji: '🎤',
  ),
  FvGiftDefinition(
    id: 'gamepad',
    label: 'Gamepad',
    cost: 12,
    category: 'creator',
    emoji: '🎮',
  ),
  FvGiftDefinition(
    id: 'camera',
    label: 'Camera',
    cost: 12,
    category: 'creator',
    emoji: '📸',
  ),
  FvGiftDefinition(
    id: 'football',
    label: 'Football',
    cost: 15,
    category: 'sports',
    emoji: '🏈',
  ),
  FvGiftDefinition(
    id: 'basketball',
    label: 'Basketball',
    cost: 15,
    category: 'sports',
    emoji: '🏀',
  ),
  FvGiftDefinition(
    id: 'soccer',
    label: 'Soccer Ball',
    cost: 15,
    category: 'sports',
    emoji: '⚽',
  ),
  FvGiftDefinition(
    id: 'baseball',
    label: 'Baseball',
    cost: 15,
    category: 'sports',
    emoji: '⚾',
  ),
  FvGiftDefinition(
    id: 'gem',
    label: 'Gem',
    cost: 20,
    category: 'fame',
    emoji: '💎',
  ),
  FvGiftDefinition(
    id: 'rocket',
    label: 'Rocket',
    cost: 20,
    category: 'fame',
    emoji: '🚀',
  ),
  FvGiftDefinition(
    id: 'moon',
    label: 'Moon',
    cost: 20,
    category: 'fame',
    emoji: '🌙',
  ),
  FvGiftDefinition(
    id: 'rainbow',
    label: 'Rainbow',
    cost: 20,
    category: 'fame',
    emoji: '🌈',
  ),
  FvGiftDefinition(
    id: 'butterfly',
    label: 'Butterfly',
    cost: 20,
    category: 'fame',
    emoji: '🦋',
  ),
  FvGiftDefinition(
    id: 'unicorn',
    label: 'Unicorn',
    cost: 25,
    category: 'fame',
    emoji: '🦄',
  ),
  FvGiftDefinition(
    id: 'panda',
    label: 'Panda',
    cost: 25,
    category: 'animals',
    emoji: '🐼',
  ),
  FvGiftDefinition(
    id: 'lion',
    label: 'Lion',
    cost: 25,
    category: 'animals',
    emoji: '🦁',
  ),
  FvGiftDefinition(
    id: 'dolphin',
    label: 'Dolphin',
    cost: 25,
    category: 'animals',
    emoji: '🐬',
  ),
  FvGiftDefinition(
    id: 'sunglasses',
    label: 'Sunglasses',
    cost: 30,
    category: 'fame',
    emoji: '🕶️',
  ),
  FvGiftDefinition(
    id: 'gold-medal',
    label: 'Gold Medal',
    cost: 30,
    category: 'fame',
    emoji: '🥇',
  ),
  FvGiftDefinition(
    id: 'trophy',
    label: 'Trophy',
    cost: 35,
    category: 'fame',
    emoji: '🏆',
  ),
  FvGiftDefinition(
    id: 'party-face',
    label: 'Party Face',
    cost: 35,
    category: 'celebrate',
    emoji: '🥳',
  ),
  FvGiftDefinition(
    id: 'crystal-ball',
    label: 'Crystal Ball',
    cost: 40,
    category: 'fame',
    emoji: '🔮',
  ),
  FvGiftDefinition(
    id: 'purple-heart',
    label: 'Purple Heart',
    cost: 40,
    category: 'fame',
    emoji: '💜',
  ),
  FvGiftDefinition(
    id: 'lightning',
    label: 'Lightning',
    cost: 45,
    category: 'fame',
    emoji: '⚡',
  ),
  FvGiftDefinition(
    id: 'planet',
    label: 'Planet',
    cost: 50,
    category: 'fame',
    emoji: '🪐',
  ),
  FvGiftDefinition(
    id: 'shooting-star',
    label: 'Shooting Star',
    cost: 60,
    category: 'fame',
    emoji: '🌠',
  ),
  FvGiftDefinition(
    id: 'castle',
    label: 'Castle',
    cost: 70,
    category: 'fame',
    emoji: '🏰',
  ),
  FvGiftDefinition(
    id: 'race-car',
    label: 'Race Car',
    cost: 75,
    category: 'fame',
    emoji: '🏎️',
  ),
  FvGiftDefinition(
    id: 'airplane',
    label: 'Airplane',
    cost: 80,
    category: 'fame',
    emoji: '✈️',
  ),
  FvGiftDefinition(
    id: 'helicopter',
    label: 'Helicopter',
    cost: 85,
    category: 'fame',
    emoji: '🚁',
  ),
  FvGiftDefinition(
    id: 'yacht',
    label: 'Yacht',
    cost: 90,
    category: 'fame',
    emoji: '🛥️',
  ),
  FvGiftDefinition(
    id: 'galaxy',
    label: 'Galaxy',
    cost: 99,
    category: 'fame',
    emoji: '🌌',
  ),
  FvGiftDefinition(
    id: 'fame-burst',
    label: 'Fame Burst',
    cost: 100,
    category: 'fameverse',
    activityEmoji: '✦',
  ),
  FvGiftDefinition(
    id: 'welcome-to-fameverse',
    label: 'Welcome to Fameverse',
    cost: 100,
    category: 'fameverse',
    activityEmoji: '✦',
    videoUrl:
        'https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/8d3fd7e2-9073-4e1b-8ef6-843a1514aae6.mp4',
    cinematic: true,
  ),
  FvGiftDefinition(
    id: 'ember-dragon',
    label: 'Ember Dragon',
    cost: 1000,
    category: 'fameverse',
    activityEmoji: '🐉',
    videoUrl:
        'https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/6ef5d526-e0d8-42ca-a382-28d53d3fe2aa.mp4',
    cinematic: true,
  ),
  FvGiftDefinition(
    id: 'celestial-phoenix',
    label: 'Celestial Phoenix',
    cost: 1000,
    category: 'fameverse',
    activityEmoji: '🔥',
    videoUrl:
        'https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/e4da59e7-2d55-4ee2-b546-cae61cf56de3.mp4',
    cinematic: true,
  ),
  FvGiftDefinition(
    id: 'abyssal-leviathan',
    label: 'Abyssal Leviathan',
    cost: 5000,
    category: 'fameverse',
    activityEmoji: '🐋',
    videoUrl:
        'https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/ee94db8e-08fe-4028-a641-47e8b0dc3b89.mp4',
    cinematic: true,
  ),
];

FvGiftDefinition? fvGiftById(String? id) {
  if (id == null) return null;
  for (final gift in fvGiftCatalog) {
    if (gift.id == id) return gift;
  }
  return null;
}

class FvGifterStats {
  const FvGifterStats({
    required this.totalCoinsSent,
    required this.giftCount,
    required this.level,
  });

  final int totalCoinsSent;
  final int giftCount;
  final int level;

  static const empty = FvGifterStats(totalCoinsSent: 0, giftCount: 0, level: 1);
}

class FvGiftSendResult {
  const FvGiftSendResult({
    required this.totalCoinsSent,
    required this.giftCount,
    required this.level,
    required this.walletBalance,
  });

  final int totalCoinsSent;
  final int giftCount;
  final int level;
  final int walletBalance;
}

class FvTapBatchResult {
  const FvTapBatchResult({
    required this.rawTapCount,
    required this.eligibleTapCount,
    required this.classification,
    required this.totalRawTaps,
    required this.totalEligibleTaps,
    this.reasons = const <String>[],
  });

  final int rawTapCount;
  final int eligibleTapCount;
  final String classification;
  final int totalRawTaps;
  final int totalEligibleTaps;
  final List<String> reasons;
}

class FvLiveDraft {
  const FvLiveDraft({
    required this.title,
    required this.goal,
    required this.wishlistGiftIds,
  });

  final String title;
  final String goal;
  final List<String> wishlistGiftIds;

  static const empty = FvLiveDraft(title: '', goal: '', wishlistGiftIds: []);
}

class FvCreatorLiveSummary {
  const FvCreatorLiveSummary({
    required this.roomId,
    required this.title,
    required this.goal,
    required this.status,
    required this.startedAt,
    required this.endedAt,
    required this.rawTaps,
    required this.giftCount,
    required this.giftCoins,
  });

  final String roomId;
  final String title;
  final String goal;
  final String status;
  final DateTime? startedAt;
  final DateTime? endedAt;
  final int rawTaps;
  final int giftCount;
  final int giftCoins;
}

class FvCreatorGiftActivity {
  const FvCreatorGiftActivity({
    required this.id,
    required this.roomId,
    required this.senderUserId,
    required this.senderDisplayName,
    required this.giftId,
    required this.quantity,
    required this.coinsSpent,
    required this.createdAt,
  });

  final String id;
  final String roomId;
  final String senderUserId;
  final String senderDisplayName;
  final String giftId;
  final int quantity;
  final int coinsSpent;
  final DateTime? createdAt;
}

class FvViewerIdentityStats {
  const FvViewerIdentityStats({
    required this.userId,
    required this.username,
    required this.displayName,
    required this.avatarUrl,
    required this.totalCoinsSent,
    required this.gifterLevel,
    required this.roomGiftCount,
    required this.roomFameTaps,
    required this.accountRole,
  });

  final String userId;
  final String? username;
  final String displayName;
  final String? avatarUrl;
  final int totalCoinsSent;
  final int gifterLevel;
  final int roomGiftCount;
  final int roomFameTaps;
  final String? accountRole;
}

class FvLiveActivitySession {
  FvLiveActivitySession(this._client, this._channel);

  final SupabaseClient _client;
  final RealtimeChannel _channel;
  final Completer<void> _subscribed = Completer<void>();
  bool _closed = false;

  void markSubscribed() {
    if (!_subscribed.isCompleted) _subscribed.complete();
  }

  Future<void> get ready =>
      _subscribed.future.timeout(const Duration(seconds: 8));

  Future<void> send(String event, Map<String, dynamic> payload) async {
    if (_closed) throw StateError('Live activity channel is closed');
    // Do not race the initial channel handshake: an early broadcast can be
    // missed by the other device before Realtime reports SUBSCRIBED.
    await ready;
    if (_closed) throw StateError('Live activity channel is closed');
    await _channel.sendBroadcastMessage(event: event, payload: payload);
  }

  Future<void> close() async {
    _closed = true;
    if (!_subscribed.isCompleted) _subscribed.complete();
    await _client.removeChannel(_channel);
  }
}

typedef FvActivityCallback = void Function(Map<String, dynamic> payload);

abstract class FameverseLiveBackend {
  Future<FvLiveRoom> startLiveRoom({
    required FvIdentity identity,
    required FvProfile profile,
    required String title,
    String goal = '',
    List<String> wishlistGiftIds = const [],
  });

  Future<void> heartbeatLiveRoom({
    required String roomId,
    required String hostUserId,
  });

  Future<void> endLiveRoom({
    required String roomId,
    required String hostUserId,
  });

  Future<FvLiveCredentials> issueLiveCredentials({
    required String roomId,
    required String role,
  });

  Future<FvLiveDraft> loadLiveDraft(String userId);
  Future<void> saveLiveDraft({
    required String userId,
    required FvLiveDraft draft,
  });
  Future<int> loadWalletBalance(String userId);
  Future<int> refillBetaWallet();
  Future<FvGifterStats> loadGifterStats(String userId);
  Future<FvGiftSendResult> recordGift({
    required String roomId,
    required String giftId,
    required int quantity,
  });
  Future<int> loadTapTotal(String roomId);
  Future<FvTapBatchResult> recordTapBatch({
    required String roomId,
    required String batchId,
    required List<double> timestamps,
  });
  Future<List<FvViewerIdentityStats>> loadViewerIdentityStats({
    required String roomId,
    required List<String> userIds,
  });
  Future<List<FvCreatorLiveSummary>> loadCreatorLiveHistory({int limit = 20});
  Future<List<FvCreatorGiftActivity>> loadCreatorGiftActivity({int limit = 50});
  Future<bool> setCreatorModerator({
    required String moderatorUserId,
    required bool enabled,
  });
  FvLiveActivitySession openLiveActivity({
    required String roomId,
    FvActivityCallback? onComment,
    FvActivityCallback? onGift,
    FvActivityCallback? onCohost,
    void Function(RealtimeSubscribeStatus status)? onStatus,
  });
}

// Co-host gift support is additive. Existing fake backends and the released
// host-only recordGift contract remain source-compatible.
abstract class FvCohostGiftBackend implements FameverseLiveBackend {
  Future<void> prepareCohostGiftSession({
    required String roomId,
    required String cohostUserId,
  });
  Future<void> activateCohostGiftSession({required String roomId});
  Future<void> renewCohostGiftSession({required String roomId});
  Future<void> clearCohostGiftSession({required String roomId});
  Future<int> loadCohostGiftCoins({
    required String roomId,
    required String cohostUserId,
  });
  Future<FvGiftSendResult> recordGiftToCohost({
    required String roomId,
    required String giftId,
    required int quantity,
    required String cohostUserId,
  });
}

class SupabaseFameverseLiveBackend extends FvCohostGiftBackend {
  SupabaseFameverseLiveBackend(this._client);

  final SupabaseClient _client;

  String _cleanTitle(String value) {
    final trimmed = value.trim();
    if (trimmed.isEmpty) return 'Live on Fameverse';
    return trimmed.length <= 80 ? trimmed : trimmed.substring(0, 80);
  }

  String _cleanGoal(String value) {
    final trimmed = value.trim();
    return trimmed.length <= 60 ? trimmed : trimmed.substring(0, 60);
  }

  List<String> _cleanWishlist(List<String> ids) {
    final allowed = fvGiftCatalog.map((gift) => gift.id).toSet();
    return ids.where(allowed.contains).toSet().toList();
  }

  @override
  Future<FvLiveRoom> startLiveRoom({
    required FvIdentity identity,
    required FvProfile profile,
    required String title,
    String goal = '',
    List<String> wishlistGiftIds = const [],
  }) async {
    final now = DateTime.now().toUtc().toIso8601String();
    final cleanWishlist = _cleanWishlist(wishlistGiftIds);

    await _client
        .from('live_rooms')
        .update({
          'status': 'ended',
          'ended_at': now,
          'heartbeat_at': now,
          'updated_at': now,
        })
        .eq('host_user_id', identity.id)
        .eq('status', 'live');

    final row = await _client
        .from('live_rooms')
        .insert({
          'host_user_id': identity.id,
          'title': _cleanTitle(title),
          'goal': _cleanGoal(goal),
          'wishlist_gift_ids': cleanWishlist,
          'status': 'live',
          'started_at': now,
          'heartbeat_at': now,
          'updated_at': now,
        })
        .select('id, host_user_id, title, goal, wishlist_gift_ids')
        .single();

    return FvLiveRoom(
      id: row['id'] as String,
      hostUserId: row['host_user_id'] as String,
      title: row['title'] as String,
      goal: (row['goal'] as String?) ?? '',
      wishlistGiftIds: ((row['wishlist_gift_ids'] as List?) ?? const [])
          .map((value) => value.toString())
          .toList(),
      fameTaps: 0,
      host: profile,
    );
  }

  @override
  Future<void> heartbeatLiveRoom({
    required String roomId,
    required String hostUserId,
  }) async {
    final now = DateTime.now().toUtc().toIso8601String();
    await _client
        .from('live_rooms')
        .update({'heartbeat_at': now, 'updated_at': now})
        .eq('id', roomId)
        .eq('host_user_id', hostUserId)
        .eq('status', 'live');
  }

  @override
  Future<void> endLiveRoom({
    required String roomId,
    required String hostUserId,
  }) async {
    final now = DateTime.now().toUtc().toIso8601String();
    await _client
        .from('live_rooms')
        .update({
          'status': 'ended',
          'ended_at': now,
          'heartbeat_at': now,
          'updated_at': now,
        })
        .eq('id', roomId)
        .eq('host_user_id', hostUserId)
        .eq('status', 'live');
  }

  @override
  Future<FvLiveCredentials> issueLiveCredentials({
    required String roomId,
    required String role,
  }) async {
    try {
      final response = await _client.functions.invoke(
        'stream-token',
        body: {'room_id': roomId, 'role': role},
      );
      final raw = response.data;
      if (raw is! Map) throw Exception('invalid-stream-token-response');
      final data = Map<String, dynamic>.from(raw);
      final apiKey = (data['api_key'] as String?)?.trim() ?? '';
      final userToken = (data['user_token'] as String?)?.trim() ?? '';
      final userId = (data['user_id'] as String?)?.trim() ?? '';
      final callId = (data['call_id'] as String?)?.trim() ?? '';
      if (apiKey.isEmpty ||
          userToken.isEmpty ||
          userId.isEmpty ||
          callId.isEmpty) {
        throw Exception('invalid-stream-token-response');
      }
      return FvLiveCredentials(
        apiKey: apiKey,
        userToken: userToken,
        userId: userId,
        callId: callId,
      );
    } on FunctionException catch (error) {
      final details = error.details;
      if (details is Map && details['error'] == 'stream-not-configured') {
        throw Exception('stream-not-configured');
      }
      rethrow;
    }
  }

  @override
  Future<FvLiveDraft> loadLiveDraft(String userId) async {
    final row = await _client
        .from('creator_live_drafts')
        .select('title, goal, wishlist_gift_ids')
        .eq('user_id', userId)
        .maybeSingle();
    if (row == null) return FvLiveDraft.empty;
    return FvLiveDraft(
      title: (row['title'] as String?) ?? '',
      goal: (row['goal'] as String?) ?? '',
      wishlistGiftIds: ((row['wishlist_gift_ids'] as List?) ?? const [])
          .map((value) => value.toString())
          .toList(),
    );
  }

  @override
  Future<void> saveLiveDraft({
    required String userId,
    required FvLiveDraft draft,
  }) async {
    await _client.from('creator_live_drafts').upsert({
      'user_id': userId,
      'title':
          _cleanTitle(draft.title) == 'Live on Fameverse' &&
              draft.title.trim().isEmpty
          ? ''
          : _cleanTitle(draft.title),
      'goal': _cleanGoal(draft.goal),
      'wishlist_gift_ids': _cleanWishlist(draft.wishlistGiftIds),
      'updated_at': DateTime.now().toUtc().toIso8601String(),
    });
  }

  @override
  Future<int> loadWalletBalance(String userId) async {
    final row = await _client
        .from('beta_coin_wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle();
    return (row?['balance'] as num?)?.toInt() ?? 0;
  }

  @override
  Future<int> refillBetaWallet() async {
    final data = await _client.rpc(
      'refill_beta_wallet',
      params: {'p_amount': 10000},
    );
    return (data as num?)?.toInt() ?? 0;
  }

  @override
  Future<FvGifterStats> loadGifterStats(String userId) async {
    final row = await _client
        .from('gifter_stats')
        .select('total_coins_sent, gift_count, level')
        .eq('user_id', userId)
        .maybeSingle();
    if (row == null) return FvGifterStats.empty;
    return FvGifterStats(
      totalCoinsSent: (row['total_coins_sent'] as num?)?.toInt() ?? 0,
      giftCount: (row['gift_count'] as num?)?.toInt() ?? 0,
      level: (row['level'] as num?)?.toInt() ?? 1,
    );
  }

  Map<String, dynamic> _firstRpcRow(dynamic data) {
    if (data is List && data.isNotEmpty && data.first is Map) {
      return Map<String, dynamic>.from(data.first as Map);
    }
    if (data is Map) return Map<String, dynamic>.from(data);
    return const {};
  }

  FvGiftSendResult _giftResult(dynamic data) {
    final row = _firstRpcRow(data);
    if (row.isEmpty) throw Exception('gift-result-missing');
    return FvGiftSendResult(
      totalCoinsSent: (row['total_coins_sent'] as num?)?.toInt() ?? 0,
      giftCount: (row['gift_count'] as num?)?.toInt() ?? 0,
      level: (row['level'] as num?)?.toInt() ?? 1,
      walletBalance: (row['wallet_balance'] as num?)?.toInt() ?? 0,
    );
  }

  @override
  Future<FvGiftSendResult> recordGift({
    required String roomId,
    required String giftId,
    required int quantity,
  }) async {
    final data = await _client.rpc(
      'send_fameverse_gift',
      params: {
        'p_room_id': roomId,
        'p_gift_id': giftId,
        'p_quantity': quantity,
      },
    );
    return _giftResult(data);
  }

  @override
  Future<FvGiftSendResult> recordGiftToCohost({
    required String roomId,
    required String giftId,
    required int quantity,
    required String cohostUserId,
  }) async {
    final data = await _client.rpc(
      'send_fameverse_gift',
      params: {
        'p_room_id': roomId,
        'p_gift_id': giftId,
        'p_quantity': quantity,
        'p_recipient_user_id': cohostUserId,
      },
    );
    return _giftResult(data);
  }

  @override
  Future<void> prepareCohostGiftSession({
    required String roomId,
    required String cohostUserId,
  }) async {
    await _client.rpc(
      'prepare_fameverse_live_cohost',
      params: {'p_room_id': roomId, 'p_cohost_user_id': cohostUserId},
    );
  }

  @override
  Future<void> activateCohostGiftSession({required String roomId}) async {
    await _client.rpc(
      'activate_fameverse_live_cohost',
      params: {'p_room_id': roomId},
    );
  }

  @override
  Future<void> renewCohostGiftSession({required String roomId}) async {
    await _client.rpc(
      'renew_fameverse_live_cohost',
      params: {'p_room_id': roomId},
    );
  }

  @override
  Future<void> clearCohostGiftSession({required String roomId}) async {
    await _client.rpc(
      'clear_fameverse_live_cohost',
      params: {'p_room_id': roomId},
    );
  }

  @override
  Future<int> loadCohostGiftCoins({
    required String roomId,
    required String cohostUserId,
  }) async {
    final data = await _client.rpc(
      'get_fameverse_cohost_gift_coins',
      params: {'p_room_id': roomId, 'p_cohost_user_id': cohostUserId},
    );
    return (data as num?)?.toInt() ?? 0;
  }

  @override
  Future<int> loadTapTotal(String roomId) async {
    final row = await _client
        .from('live_tap_totals')
        .select('raw_taps')
        .eq('room_id', roomId)
        .maybeSingle();
    return (row?['raw_taps'] as num?)?.toInt() ?? 0;
  }

  @override
  Future<FvTapBatchResult> recordTapBatch({
    required String roomId,
    required String batchId,
    required List<double> timestamps,
  }) async {
    final data = await _client.rpc(
      'record_live_tap_batch',
      params: {
        'p_room_id': roomId,
        'p_batch_id': batchId,
        'p_timestamps': timestamps,
      },
    );
    final row = _firstRpcRow(data);
    if (row.isEmpty) throw Exception('tap-result-missing');
    return FvTapBatchResult(
      rawTapCount: (row['raw_tap_count'] as num?)?.toInt() ?? 0,
      eligibleTapCount: (row['eligible_tap_count'] as num?)?.toInt() ?? 0,
      classification: (row['classification'] as String?) ?? 'unknown',
      totalRawTaps: (row['total_raw_taps'] as num?)?.toInt() ?? 0,
      totalEligibleTaps: (row['total_eligible_taps'] as num?)?.toInt() ?? 0,
      reasons: (row['reasons'] as List? ?? const [])
          .map((value) => value.toString())
          .toList(),
    );
  }

  @override
  Future<List<FvViewerIdentityStats>> loadViewerIdentityStats({
    required String roomId,
    required List<String> userIds,
  }) async {
    if (userIds.isEmpty) return const [];
    final data = await _client.rpc(
      'get_live_viewer_identity_stats',
      params: {'p_room_id': roomId, 'p_user_ids': userIds.toSet().toList()},
    );
    return (data as List? ?? const []).map((raw) {
      final row = Map<String, dynamic>.from(raw as Map);
      return FvViewerIdentityStats(
        userId: row['user_id'] as String,
        username: row['username'] as String?,
        displayName: (row['display_name'] as String?) ?? 'Fameverse viewer',
        avatarUrl: row['avatar_url'] as String?,
        totalCoinsSent: (row['total_coins_sent'] as num?)?.toInt() ?? 0,
        gifterLevel: (row['gifter_level'] as num?)?.toInt() ?? 1,
        roomGiftCount: (row['room_gift_count'] as num?)?.toInt() ?? 0,
        roomFameTaps: (row['room_fame_taps'] as num?)?.toInt() ?? 0,
        accountRole: row['account_role'] as String?,
      );
    }).toList();
  }

  @override
  Future<List<FvCreatorLiveSummary>> loadCreatorLiveHistory({
    int limit = 20,
  }) async {
    final data = await _client.rpc(
      'get_creator_live_history',
      params: {'p_limit': limit},
    );
    return (data as List? ?? const []).map((raw) {
      final row = Map<String, dynamic>.from(raw as Map);
      return FvCreatorLiveSummary(
        roomId: row['room_id'] as String,
        title: (row['title'] as String?) ?? 'Live on Fameverse',
        goal: (row['goal'] as String?) ?? '',
        status: (row['status'] as String?) ?? 'ended',
        startedAt: DateTime.tryParse((row['started_at'] as String?) ?? ''),
        endedAt: DateTime.tryParse((row['ended_at'] as String?) ?? ''),
        rawTaps: (row['raw_taps'] as num?)?.toInt() ?? 0,
        giftCount: (row['gift_count'] as num?)?.toInt() ?? 0,
        giftCoins: (row['gift_coins'] as num?)?.toInt() ?? 0,
      );
    }).toList();
  }

  @override
  Future<List<FvCreatorGiftActivity>> loadCreatorGiftActivity({
    int limit = 50,
  }) async {
    final data = await _client.rpc(
      'get_creator_gift_activity',
      params: {'p_limit': limit},
    );
    return (data as List? ?? const []).map((raw) {
      final row = Map<String, dynamic>.from(raw as Map);
      return FvCreatorGiftActivity(
        id: row['gift_event_id'] as String,
        roomId: row['room_id'] as String,
        senderUserId: row['sender_user_id'] as String,
        senderDisplayName:
            (row['sender_display_name'] as String?) ?? 'Fameverse viewer',
        giftId: row['gift_id'] as String,
        quantity: (row['quantity'] as num?)?.toInt() ?? 1,
        coinsSpent: (row['coins_spent'] as num?)?.toInt() ?? 0,
        createdAt: DateTime.tryParse((row['created_at'] as String?) ?? ''),
      );
    }).toList();
  }

  @override
  Future<bool> setCreatorModerator({
    required String moderatorUserId,
    required bool enabled,
  }) async {
    final data = await _client.rpc(
      'set_creator_moderator',
      params: {'p_moderator_user_id': moderatorUserId, 'p_enabled': enabled},
    );
    final row = _firstRpcRow(data);
    return row['is_moderator'] == true;
  }

  Map<String, dynamic> _broadcastPayload(Map<String, dynamic> raw) {
    final nested = raw['payload'];
    return nested is Map ? Map<String, dynamic>.from(nested) : raw;
  }

  @override
  FvLiveActivitySession openLiveActivity({
    required String roomId,
    FvActivityCallback? onComment,
    FvActivityCallback? onGift,
    FvActivityCallback? onCohost,
    void Function(RealtimeSubscribeStatus status)? onStatus,
  }) {
    final channel = _client.channel(
      'live-activity:$roomId',
      opts: const RealtimeChannelConfig(ack: true, self: false),
    );
    if (onComment != null) {
      channel.onBroadcast(
        event: 'comment',
        callback: (payload) => onComment(_broadcastPayload(payload)),
      );
    }
    if (onGift != null) {
      channel.onBroadcast(
        event: 'gift',
        callback: (payload) => onGift(_broadcastPayload(payload)),
      );
    }
    if (onCohost != null) {
      const cohostEvents = <String>[
        'cohost-request',
        'cohost-invite',
        'cohost-invite-accepted',
        'cohost-invite-declined',
        'cohost-invite-cancelled',
        'cohost-accept',
        'cohost-decline',
        'cohost-active',
        'cohost-gift-ready',
        'cohost-source-left',
        'cohost-ended',
        // Temporary profile-photo fallback while a lens is switching.
        'camera-flip',
      ];
      for (final event in cohostEvents) {
        channel.onBroadcast(
          event: event,
          callback: (payload) {
            final data = _broadcastPayload(payload);
            onCohost({...data, '_event': event});
          },
        );
      }
    }
    final session = FvLiveActivitySession(_client, channel);
    channel.subscribe((status, error) {
      if (status == RealtimeSubscribeStatus.subscribed) {
        session.markSubscribed();
      }
      onStatus?.call(status);
    });
    return session;
  }
}
