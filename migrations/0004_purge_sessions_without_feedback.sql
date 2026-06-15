-- 0004_purge_sessions_without_feedback.sql
-- One-time cleanup: remove every session that has no feedback row, plus its
-- related messages and coach_logs.
--
-- After this migration:
--   • Every remaining session has a feedback row (= completed history).
--   • The "1 active session per (user, situation)" invariant from 0003 is
--     trivially preserved because all active sessions are also removed
--     (active sessions never have feedback yet — they are in-progress).
--
-- WARNING: this is destructive. Any in-progress chat the user has open will
-- become invalid (the next message they send will 404). Run only when
-- intentionally clearing both in-progress and orphan sessions.

-- 1. Delete coach_logs for orphan sessions
DELETE FROM coach_logs
WHERE session_id IN (
  SELECT s.id FROM sessions s
  LEFT JOIN feedbacks f ON f.session_id = s.id
  WHERE f.session_id IS NULL
);

-- 2. Delete messages for orphan sessions
DELETE FROM messages
WHERE session_id IN (
  SELECT s.id FROM sessions s
  LEFT JOIN feedbacks f ON f.session_id = s.id
  WHERE f.session_id IS NULL
);

-- 3. Delete the orphan sessions themselves
DELETE FROM sessions
WHERE id NOT IN (SELECT session_id FROM feedbacks);
