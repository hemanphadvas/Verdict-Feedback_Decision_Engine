# Mobile App Offline Behavior (synthetic KB article)

The mobile app caches the last-loaded view for offline viewing but does
not sync writes made while offline. Known, expected behavior:

- Edits made while offline are queued locally and only sync once the
  device regains connectivity.
- If the app is force-closed while offline edits are queued, those edits
  are discarded — this is a known limitation, not a bug.
- Conflicting edits (same record changed online and offline) always keep
  the online version; the offline edit is dropped silently.

Full offline write support with conflict resolution is not currently
supported on mobile. Advise users to avoid editing records while offline
if the edit is important, and to keep the app open (not force-closed)
until it shows "Synced" after reconnecting.
