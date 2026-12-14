# Issue 187 Native app-open QA

Default builds do not mount this observer or call the daily-open RPC. A QA
build must explicitly supply `FAMEVERSE_FIRST_VERSE_QA=true`,
`FAMEVERSE_FIRST_VERSE_QA_URL` and
`FAMEVERSE_FIRST_VERSE_QA_PUBLISHABLE_KEY` for the same authorized, distinct
HTTPS Supabase project. The production hostname and secret keys are rejected;
malformed explicit QA configuration stops before connecting to Supabase.

Use the isolated environment only once its reviewed `record_daily_open`
candidate is available. Confirm one UTC-day record after cold launch,
foreground, and fresh sign-in; confirm a same-day retry doesn't duplicate it;
then verify across UTC midnight, sign-out, account switch, and network loss.
Keep existing eligibility and streak computation on the server. Never use the
device clock or production records for QA. No native badge or mission change is
part of this branch. No signed-device or hosted QA acceptance is recorded here.
