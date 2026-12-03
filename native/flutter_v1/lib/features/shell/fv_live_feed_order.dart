/// Preserve the current swipe sequence through discovery refreshes.
/// Ended rooms disappear and newly discovered rooms enter in ranked order.
/// A deliberate lane change supplies an empty previous order.
List<String> fvRetainLiveFeedOrder(
  Iterable<String> previousIds,
  Iterable<String> rankedIds,
) {
  final remaining = rankedIds.toSet();
  return [
    for (final id in previousIds)
      if (remaining.remove(id)) id,
    ...remaining,
  ];
}
