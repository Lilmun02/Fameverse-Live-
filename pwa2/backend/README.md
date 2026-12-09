# Rolling streak candidate — development only

No production SQL has been applied. The legacy RPCs remain untouched for native clients.
The owner exception must be configured by the authorized deployment operator using the immutable authenticated UUID of the original owner account (not username or account_roles); the singleton constraint prevents a second exemption. Do not enable the new client against production before this configuration and migration approval.

Legacy rows only contain UTC dates, not actual last-open timestamps. The first v2 app opening preserves an active legacy run and best as a one-time transition grace; after that the new record uses exact server timestamps, with a 24-hour maximum between recorded opens. Streak increments once per elapsed 24-hour period of an uninterrupted run when an opening is recorded. Owner streak uses auth.users.created_at and never requires an opening. No coins, live activity or gifts are involved.

CI uses a disposable PostgreSQL instance with a minimal auth fixture, not live Supabase. A staging Supabase security check and authenticated cross-client acceptance are still required. Existing native opens are not recorded in v2 until native integration; plan the shared cutover before publication.
