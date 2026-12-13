# First Verse activity release candidate
The approved five required missions are encoded in the V2 UI and staged SQL.
The old eight client mission calls are removed. No legacy credit is converted.
Historical earned badges remain earned pending CEO direction. No seven-day
cutoff or bonus story target is invented. Sessions use individual verified
connected intervals; confirm this interpretation against CEO before release.
`supabase/release-candidates/first_verse_activity_v2.sql` is an executable
candidate, NOT an applied migration. Supabase CLI is unavailable here; convert
to a proper migration using the CLI in an isolated test environment.
Required integration: a verified server/Stream activity writer populates
verified_sessions from authenticated provider events; never accept client
duration, raw comments or arbitrary like totals as proof. Direct client
live_rooms writes are not sufficient proof. Verify story object existence
and retention as part of acceptance. Native version parity is required.
Run isolated DB tests for boundaries, role access, duplicate opens and
sessions, historical award retention, policies and revoked members.
Do not deploy or apply the staged SQL until CEO acceptance.
