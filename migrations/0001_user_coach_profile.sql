-- 0001_user_coach_profile.sql
-- Long-term Coach memory per user. Updated at the end of each session by the Coach Agent.

CREATE TABLE IF NOT EXISTS user_coach_profile (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  session_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row-level security: a user can only see/edit their own profile.
ALTER TABLE user_coach_profile ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user reads own coach profile" ON user_coach_profile;
CREATE POLICY "user reads own coach profile" ON user_coach_profile
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "user upserts own coach profile" ON user_coach_profile;
CREATE POLICY "user upserts own coach profile" ON user_coach_profile
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Service role bypasses RLS automatically; the Coach Agent writes via service client.
