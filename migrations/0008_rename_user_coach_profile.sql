-- Rename user_coach_profile → user_coach_memory to better reflect its purpose
-- as long-term coach memory rather than a static profile.

ALTER TABLE user_coach_profile RENAME TO user_coach_memory;

DROP POLICY IF EXISTS "user reads own coach profile" ON user_coach_memory;
CREATE POLICY "user reads own coach memory" ON user_coach_memory
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user upserts own coach profile" ON user_coach_memory;
CREATE POLICY "user upserts own coach memory" ON user_coach_memory
  FOR ALL USING (auth.uid() = user_id);
