import 'dart:convert';
import 'dart:io';

import 'package:fameverse_live/data/fv_system_alert_preferences_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  const account = '00000000-0000-4000-8000-000000000001';
  const other = '00000000-0000-4000-8000-000000000002';
  final methods = <String>[];
  final queries = <Map<String, String>>[];
  final bodies = <Map<String, dynamic>>[];
  late HttpServer server;
  late SupabaseClient client;
  late SupabaseFvSystemAlertPreferencesRepository repository;
  late List<Object> responses;

  setUp(() async {
    methods.clear();
    queries.clear();
    bodies.clear();
    responses = [];
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((request) async {
      methods.add(request.method);
      queries.add(request.uri.queryParameters);
      final body = await utf8.decoder.bind(request).join();
      if (body.isNotEmpty) bodies.add(jsonDecode(body) as Map<String, dynamic>);
      request.response.headers.contentType = ContentType.json;
      if (request.uri.path != '/rest/v1/system_alert_preferences') {
        request.response.statusCode = 404;
      } else {
        request.response.write(jsonEncode(responses.removeAt(0)));
      }
      await request.response.close();
    });
    client = SupabaseClient(
      'http://127.0.0.1:${server.port}',
      'fixture-key',
      authOptions: const AuthClientOptions(autoRefreshToken: false),
    );
    final expires = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600;
    final payload = base64Url
        .encode(utf8.encode(jsonEncode({'exp': expires, 'sub': account})))
        .replaceAll('=', '');
    await client.auth.setInitialSession(
      jsonEncode({
        'access_token': 'e30.$payload.fixture',
        'refresh_token': 'fixture',
        'token_type': 'bearer',
        'user': {'id': account},
      }),
    );
    repository = SupabaseFvSystemAlertPreferencesRepository(client);
  });

  tearDown(() async {
    await client.dispose();
    await server.close(force: true);
  });

  test('missing preference defaults off without a side-effect write', () async {
    responses = [[]];

    expect(await repository.load(account), isFalse);
    expect(methods, ['GET']);
    expect(queries.single, {
      'select': 'user_id,opted_in',
      'user_id': 'eq.$account',
    });
    expect(bodies, isEmpty);
  });

  test(
    'opt-in and opt-out submit and verify only the current account',
    () async {
      responses = [
        [
          {'user_id': account, 'opted_in': true},
        ],
        [
          {'user_id': account, 'opted_in': false},
        ],
      ];

      expect(await repository.setOptedIn(account, true), isTrue);
      expect(await repository.setOptedIn(account, false), isFalse);
      expect(methods, ['POST', 'POST']);
      expect(bodies, [
        {'user_id': account, 'opted_in': true},
        {'user_id': account, 'opted_in': false},
      ]);
      expect(
        queries.every((query) => query['on_conflict'] == 'user_id'),
        isTrue,
      );
    },
  );

  test('rejects a different targeted account without a request', () async {
    await expectLater(repository.load(other), throwsStateError);
    await expectLater(repository.setOptedIn(other, true), throwsStateError);
    expect(methods, isEmpty);
  });

  test('never treats a mismatched response as confirmed opt-in', () async {
    responses = [
      [
        {'user_id': other, 'opted_in': true},
      ],
      [
        {'user_id': account, 'opted_in': false},
      ],
    ];
    await expectLater(repository.setOptedIn(account, true), throwsStateError);
    await expectLater(repository.setOptedIn(account, true), throwsStateError);
  });
}
