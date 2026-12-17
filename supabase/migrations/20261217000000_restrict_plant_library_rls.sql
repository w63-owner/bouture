-- Restrict plant_library visibility to the owner only.
--
-- Previously the table was readable by everyone (anon role included), which
-- exposed personal notes and collection status to unauthenticated visitors.
-- Public profiles will no longer surface the plant library — only active
-- listings (already protected by their own "is_active" policy) are shown.

DROP POLICY IF EXISTS "Public can view plant library entries" ON plant_library;

CREATE POLICY "Users can view own plant library"
  ON plant_library FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);
