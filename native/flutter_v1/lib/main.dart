import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app/fameverse_app.dart';
import 'app/fv_daily_open_staging.dart';
import 'data/fameverse_backend.dart';
import 'data/fameverse_live_backend.dart';

const _supabaseUrl = 'https://lwasmvzsagowgmiqssph.supabase.co';
const _supabasePublishableKey =
    'sb_publishable_Zukw53JQ0R_rMuxxC1eeRg_28_QavNC';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const firstVerseQa = bool.fromEnvironment('FAMEVERSE_FIRST_VERSE_QA');
  final staging = FvDailyOpenQaConfig.parse(
    enabled: firstVerseQa,
    url: const String.fromEnvironment('FAMEVERSE_FIRST_VERSE_QA_URL'),
    publishableKey: const String.fromEnvironment(
      'FAMEVERSE_FIRST_VERSE_QA_PUBLISHABLE_KEY',
    ),
    productionUrl: _supabaseUrl,
  );
  if (firstVerseQa && staging == null) {
    throw StateError('First Verse QA requires a separate staging project.');
  }
  await Supabase.initialize(
    url: staging?.url.toString() ?? _supabaseUrl,
    publishableKey: staging?.publishableKey ?? _supabasePublishableKey,
  );
  final client = Supabase.instance.client;
  final app = FameverseApp(
    backend: SupabaseFameverseBackend(client),
    liveBackend: SupabaseFameverseLiveBackend(client),
  );
  if (staging == null) {
    runApp(app);
    return;
  }
  runApp(
    FvDailyOpenObserver(
      initialAccount: client.auth.currentSession?.user.id,
      authChanges: client.auth.onAuthStateChange.map(
        (change) => FvDailyOpenAuthSignal(
          change.session?.user.id,
          reauthenticated: change.event == AuthChangeEvent.signedIn,
        ),
      ),
      record: (account) async {
        final session = client.auth.currentSession;
        if (session != null && session.user.id == account) {
          await staging.record(session.accessToken);
        }
      },
      child: app,
    ),
  );
}
