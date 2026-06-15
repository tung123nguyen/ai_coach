-- 0002_block_based_coach.sql
-- Move both feedback surfaces (session-end feedback + per-message feedback) to a
-- block-based output shape so the UI can render dynamic structure instead of
-- a fixed 3-card / 4-section layout.

-- ── feedbacks: drop & rebuild ────────────────────────────────────────────────
DROP TABLE IF EXISTS feedbacks;

CREATE TABLE feedbacks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  UUID NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
  blocks      JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_feedbacks_session_id ON feedbacks(session_id);

ALTER TABLE feedbacks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user reads own feedbacks" ON feedbacks;
CREATE POLICY "user reads own feedbacks" ON feedbacks
  FOR SELECT USING (
    session_id IN (SELECT id FROM sessions WHERE user_id = auth.uid())
  );

-- Service role bypasses RLS; the Coach Agent writes via service client.

-- ── coach_logs: drop legacy display columns, add blocks ──────────────────────
-- We keep `severity` and `issue` because the analyzer + Coach Agent still
-- consume them. Display fields are replaced by `blocks JSONB`.

ALTER TABLE coach_logs
  DROP COLUMN IF EXISTS thinking_directions,
  DROP COLUMN IF EXISTS suggestions,
  DROP COLUMN IF EXISTS explanation;

ALTER TABLE coach_logs
  ADD COLUMN IF NOT EXISTS blocks JSONB NOT NULL DEFAULT '[]'::jsonb;
