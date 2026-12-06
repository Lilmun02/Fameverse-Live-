/// Room-local comment delivery guard. No retry of uncertain sends.
class FvLiveCommentGate {
  FvLiveCommentGate({this.maxSeen = 512}) : assert(maxSeen > 0);

  final int maxSeen;
  final Set<String> _seen = {};
  bool _ready = false;
  bool _sending = false;
  bool _closed = false;

  bool get isReady => _ready && !_closed;
  bool get isSending => _sending;

  void updateReady(bool ready) {
    if (!_closed) _ready = ready;
  }

  bool beginSend() {
    if (!isReady || _sending) return false;
    _sending = true;
    return true;
  }

  void finishSend() => _sending = false;

  bool accept(String? id) {
    if (_closed) return false;
    if (id == null || id.isEmpty) return true;
    if (!_seen.add(id)) return false;
    if (_seen.length > maxSeen) _seen.remove(_seen.first);
    return true;
  }

  void close() {
    _closed = true;
    _ready = false;
  }
}
