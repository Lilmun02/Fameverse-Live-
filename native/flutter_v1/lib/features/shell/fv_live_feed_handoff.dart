/// A viewer transition has an empty frame, allowing the outgoing widget to
/// register transport cleanup before its replacement can mount.
class FvLiveFeedHandoff {
  String? _target;
  String? _mounted;
  int _generation = 0;

  void initialize(String? roomId) {
    _target = roomId;
    _mounted = roomId;
    _generation++;
  }

  bool canMount(String roomId) => _mounted == roomId;

  int? select(String? roomId) {
    if (roomId == _target) return null;
    _target = roomId;
    _mounted = null;
    final generation = ++_generation;
    return roomId == null ? null : generation;
  }

  bool complete(int generation) {
    if (generation != _generation || _target == null) return false;
    _mounted = _target;
    return true;
  }
}
