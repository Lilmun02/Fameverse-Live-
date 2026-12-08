part of 'fameverse_live_backend.dart';

// A gift has already been recorded before its presentation is broadcast.
// Reject negative acknowledgments so existing delivery retries reuse the same
// receipt ID. Never retry the wallet debit or gift transaction here.
void fvRequireGiftBroadcastAck(ChannelResponse response) {
  if (response != ChannelResponse.ok) {
    throw StateError(
      'Gift receipt broadcast not acknowledged: ${response.name}',
    );
  }
}
