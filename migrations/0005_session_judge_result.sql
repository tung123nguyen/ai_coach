-- 0005_session_judge_result.sql
-- Store AI Judge output on each session so the UI can show PASS / FAIL,
-- score, and reasoning after the session ends.

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS judge_result JSONB;
