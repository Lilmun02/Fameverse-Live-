import 'package:fameverse_live/data/fameverse_live_backend.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  test('successful gift broadcast acknowledgment is accepted', () {
    expect(
      () => fvRequireGiftBroadcastAck(ChannelResponse.ok),
      returnsNormally,
    );
  });

  test('negative gift delivery responses activate existing retry path', () {
    for (final response in ChannelResponse.values) {
      if (response == ChannelResponse.ok) continue;
      expect(() => fvRequireGiftBroadcastAck(response), throwsStateError);
    }
  });
}
