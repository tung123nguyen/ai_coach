-- 0006_session_end_reason.sql
-- Track why session ended so the UI can distinguish manual exit from judge-driven auto-end.

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS end_reason TEXT;
