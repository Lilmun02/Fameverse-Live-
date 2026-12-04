-- Recorded from live migration 20261204094834 (private_follow_lists). Already applied; do not re-run.
-- Visitors use get_profile_social_counts; only participants can list an edge.
alter policy "authenticated users can read follows" on public.follows
  using ((select auth.uid()) = follower_id or (select auth.uid()) = following_id);
