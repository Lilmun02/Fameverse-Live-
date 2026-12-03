import 'dart:async';

typedef FvLiveDraftSaved = ({String accountId, String title, String goal});

final _changes = StreamController<FvLiveDraftSaved>.broadcast(sync: true);

/// Ephemeral signals for mounted Live setups, not a cache or a backend write.
Stream<FvLiveDraftSaved> get fvLiveDraftSaves => _changes.stream;

void notifyFvLiveDraftSaved(FvLiveDraftSaved draft) => _changes.add(draft);
