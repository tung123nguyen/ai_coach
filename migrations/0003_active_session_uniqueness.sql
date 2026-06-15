-- 0003_active_session_uniqueness.sql
-- A user can have at most one ACTIVE session per situation. Enforce at the DB
-- layer with a partial unique index so racing inserts can't both succeed.
-- Application code (POST /api/sessions) does a friendly pre-check too, but
-- this is the source of truth.

-- ── Pre-clean: collapse pre-existing duplicates ──────────────────────────────
-- For each (user_id, situation_id) pair with >1 active session, keep the most
-- recently started one and mark the rest as ended. We don't delete data —
-- old sessions become history rows on the practice/[situationId] page.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY user_id, situation_id
      ORDER BY started_at DESC
    ) AS rn
  FROM sessions
  WHERE status = 'active'
)
UPDATE sessions
SET status = 'ended',
    ended_at = COALESCE(ended_at, NOW())
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- ── Create the constraint ────────────────────────────────────────────────────
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_one_active_per_situation
  ON sessions (user_id, situation_id)
  WHERE status = 'active';
