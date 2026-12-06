/// Only an active, successfully joined viewer may submit live taps.
/// The server remains authoritative for fraud detection and tap totals.
bool fvCanCaptureLiveTap({
  required bool joined,
  required bool foreground,
  required bool available,
}) => joined && foreground && available;
