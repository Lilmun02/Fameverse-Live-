import 'dart:convert';
import 'dart:io';

import 'package:fameverse_live/data/fv_live_preferences_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  const account = '00000000-0000-4000-8000-000000000001';
  const other = '00000000-0000-4000-8000-000000000002';
  const draft = FvLivePreferenceDraft(title: '  Tonight  ', goal: ' 10 taps ');
  final calls =
      <
        ({
          String method,
          Uri uri,
          String prefer,
          String? auth,
          Map<String, dynamic>? data,
        })
      >[];
  late HttpServer server;
  late SupabaseClient client;
  late SupabaseFvLivePreferencesRepository repository;
  late List<Object> responses;
  late String token;

  Map<String, dynamic> savedRow({String userId = account}) => {
    'user_id': userId,
    'title': 'Tonight',
    'goal': '10 taps',
  };

  Future<void> sessionFor(String userId) {
    final expires = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600;
    final payload = base64Url
        .encode(utf8.encode(jsonEncode({'exp': expires, 'sub': userId})))
        .replaceAll('=', '');
    token = 'e30.$payload.fixture';
    return client.auth.setInitialSession(
      jsonEncode({
        'access_token': token,
        'refresh_token': 'fixture',
        'token_type': 'bearer',
        'user': {'id': userId},
      }),
    );
  }

  setUp(() async {
    calls.clear();
    responses = [];
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((request) async {
      final body = await utf8.decoder.bind(request).join();
      calls.add((
        method: request.method,
        uri: request.uri,
        prefer: request.headers.value('prefer') ?? '',
        auth: request.headers.value('authorization'),
        data: body.isEmpty ? null : jsonDecode(body) as Map<String, dynamic>,
      ));
      final value = responses.removeAt(0);
      request.response.headers.contentType = ContentType.json;
      request.response
        ..statusCode = request.method == 'POST' ? 201 : 200
        ..write(jsonEncode(value));
      await request.response.close();
    });
    client = SupabaseClient(
      'http://127.0.0.1:${server.port}',
      'fixture-key',
      authOptions: const AuthClientOptions(autoRefreshToken: false),
    );
    await sessionFor(account);
    repository = SupabaseFvLivePreferencesRepository(client);
  });

  tearDown(() async {
    await client.dispose();
    await server.close(force: true);
  });

  test(
    'load reads the signed-in account draft without wishlist access',
    () async {
      responses = [
        [savedRow()],
      ];

      final result = await repository.load(account);

      expect(result.title, 'Tonight');
      expect(result.goal, '10 taps');
      final call = calls.single;
      expect(call.method, 'GET');
      expect(call.uri.path, '/rest/v1/creator_live_drafts');
      expect(call.uri.queryParameters['user_id'], 'eq.$account');
      expect(call.uri.queryParameters['select'], 'user_id,title,goal');
      expect(call.auth, 'Bearer $token');
    },
  );

  test(
    'update writes only title, goal and timestamp, never wishlist',
    () async {
      responses = [
        [savedRow()],
      ];

      final result = await repository.save(account, draft);

      expect(result.title, 'Tonight');
      expect(result.goal, '10 taps');
      final call = calls.single;
      expect(call.method, 'PATCH');
      expect(call.uri.queryParameters['user_id'], 'eq.$account');
      expect(call.data?.keys, unorderedEquals(['title', 'goal', 'updated_at']));
      expect(call.data?['title'], 'Tonight');
      expect(call.data?['goal'], '10 taps');
      expect(call.auth, 'Bearer $token');
    },
  );

  test('missing row creates without setting wishlist', () async {
    responses = [
      [],
      [savedRow()],
    ];

    final result = await repository.save(account, draft);

    expect(result.title, 'Tonight');
    expect(calls.map((call) => call.method), ['PATCH', 'POST']);
    expect(calls.last.prefer, contains('resolution=ignore-duplicates'));
    expect(calls.last.prefer, contains('missing=default'));
    expect(
      calls.last.data?.keys,
      unorderedEquals(['user_id', 'title', 'goal', 'updated_at']),
    );
  });

  test(
    'a concurrent insert triggers only another column-specific update',
    () async {
      responses = [
        [],
        [],
        [savedRow()],
      ];

      final result = await repository.save(account, draft);

      expect(result.title, 'Tonight');
      expect(calls.map((call) => call.method), ['PATCH', 'POST', 'PATCH']);
      expect(calls.last.data, isNot(contains('wishlist_gift_ids')));
    },
  );

  test(
    'a changed account is rejected before any old-account request',
    () async {
      await sessionFor(other);

      await expectLater(repository.load(account), throwsStateError);
      await expectLater(repository.save(account, draft), throwsStateError);

      expect(calls, isEmpty);
    },
  );

  test('returned row must match account and the saved values', () async {
    responses = [
      [savedRow(userId: other)],
    ];
    await expectLater(repository.save(account, draft), throwsStateError);
    responses = [
      [savedRow()..['title'] = 'not saved'],
    ];
    await expectLater(repository.save(account, draft), throwsStateError);
  });
}
