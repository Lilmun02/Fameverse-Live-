import 'dart:convert';
import 'dart:io';

import 'package:fameverse_live/data/fv_system_inbox_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  const account = '00000000-0000-4000-8000-000000000001';
  const other = '00000000-0000-4000-8000-000000000002';
  final seen = <Uri>[];
  late HttpServer server;
  late SupabaseClient client;
  late int privateStatus;
  late String privateCode;

  setUp(() async {
    seen.clear();
    privateStatus = HttpStatus.ok;
    privateCode = '';
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((request) async {
      await request.drain<void>();
      seen.add(request.uri);
      final response = request.response;
      response.headers.contentType = ContentType.json;
      Object body = [];
      if (request.uri.path == '/auth/v1/token') {
        String encode(Object value) => base64Url
            .encode(utf8.encode(jsonEncode(value)))
            .replaceAll('=', '');
        final expiry = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600;
        body = {
          'access_token':
              '${encode({'alg': 'HS256'})}.${encode({'sub': account, 'exp': expiry})}.fixture',
          'token_type': 'bearer',
          'refresh_token': 'fixture-only',
          'expires_in': 3600,
          'user': {'id': account, 'app_metadata': {}, 'user_metadata': {}},
        };
      } else if (request.uri.path == '/rest/v1/app_update_notices') {
        body = [
          {'id': 'public-test', 'title': 'Public update', 'summary': 'News'},
        ];
      } else if (request.uri.path == '/rest/v1/fv_system_user_notices') {
        response.statusCode = privateStatus;
        body = privateStatus == HttpStatus.ok
            ? [
                {
                  'id': 'private-fixture',
                  'user_id': account,
                  'event_key': 'first-verse-earned',
                  'title': 'Saved achievement',
                  'body': 'A private result.',
                  'published_at': '2026-12-03T02:00:00Z',
                },
                {
                  'id': 'foreign-fixture',
                  'user_id': other,
                  'event_key': 'other-user',
                  'title': 'Do not render',
                  'body': 'Wrong account.',
                },
              ]
            : {'code': privateCode, 'message': 'fixture error'};
      } else if (request.uri.path == '/rest/v1/rpc/get_beta_program_status') {
        body = [
          {
            'enrolled': true,
            'member_status': 'earned',
            'badge_unlocked': true,
            'required_total': 8,
            'completed_required': 8,
            'badge_unlocked_at': '2026-12-02T02:00:00Z',
          },
        ];
      } else {
        response.statusCode = HttpStatus.notFound;
      }
      response.write(jsonEncode(body));
      await response.close();
    });
    client = SupabaseClient('http://127.0.0.1:${server.port}', 'test-key');
    await client.auth.signInWithPassword(
      email: 'fixture@example.test',
      password: 'fixture-only-password',
    );
  });

  tearDown(() async {
    await client.dispose();
    await server.close(force: true);
  });

  test(
    'shows only the current account and prefers the durable milestone once',
    () async {
      final notices = await SupabaseFvSystemInboxRepository(
        client,
      ).loadForUser(account);
      expect(notices.map((notice) => notice.title), [
        'Saved achievement',
        'Public update',
      ]);
      final privateQuery = seen.singleWhere(
        (uri) => uri.path == '/rest/v1/fv_system_user_notices',
      );
      expect(privateQuery.queryParameters['user_id'], 'eq.$account');
      expect(notices.first.summary, 'A private result.');
    },
  );

  test('a baseline without the new table keeps existing notices', () async {
    privateStatus = HttpStatus.notFound;
    privateCode = 'PGRST205';
    final notices = await SupabaseFvSystemInboxRepository(
      client,
    ).loadForUser(account);
    expect(notices.map((notice) => notice.id), [
      'first-verse-earned',
      'public-test',
    ]);
  });

  test(
    'a private notice permission problem is not treated as an empty inbox',
    () async {
      privateStatus = HttpStatus.forbidden;
      privateCode = '42501';
      await expectLater(
        SupabaseFvSystemInboxRepository(client).loadForUser(account),
        throwsA(isA<PostgrestException>()),
      );
    },
  );
}
