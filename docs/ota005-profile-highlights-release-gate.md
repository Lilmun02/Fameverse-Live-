# OTA 005 Highlights — release blocker

This is a review draft, not an applied migration. The user requested Highlights beside vertical Stories. The proposed behavior saves a separate private copy of a selected active Story and permits the owner to remove it without changing the original. Other signed-in viewers can view published Highlights but cannot create or delete them for another account.

Before publication:
- Confirm the proposed retention model and obtain explicit authorization for the production migration. Do not deploy the draft SQL directly.
- Generate a versioned migration with the Supabase CLI and test the draft on an isolated Supabase environment.
- Verify Storage copy preserves the eTag metadata used by the owner/active-Story validation helper; reject publication if not confirmed. Test source and destination policies, signed URL access, duplicate prevention, expired and deleted sources, removal, and original Story independence.
- Reconcile orphan private copies after failed or ambiguous insert responses; never delete a possibly committed copy blindly.
- Run DB security advisors, executable native tests, and signed platform validation. No new native dependencies.
- Verify both platforms physically; no public production rollout.

Current deployment remains Patch 004. The draft must not be represented as functional on production until these gates are met.
