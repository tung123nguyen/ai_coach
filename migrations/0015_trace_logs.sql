-- 0015_trace_logs.sql
-- Persist request trace events together with session snapshots when available.

CREATE TABLE IF NOT EXISTS trace_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  route TEXT NOT NULL,
  method TEXT NULL,
  path TEXT NULL,
  request_id TEXT NOT NULL,
  trace_id TEXT NOT NULL,
  level TEXT NOT NULL,
  event TEXT NOT NULL,
  status INT NULL,
  duration_ms INT NULL,
  message TEXT NULL,
  error_name TEXT NULL,
  error_message TEXT NULL,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb,
  session_content JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trace_logs_session_created_at
  ON trace_logs(session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trace_logs_trace_id
  ON trace_logs(trace_id);

ALTER TABLE trace_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users read own trace logs" ON trace_logs;
CREATE POLICY "users read own trace logs" ON trace_logs
  FOR SELECT USING (user_id = auth.uid());

GRANT SELECT ON trace_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON trace_logs TO service_role;

-- Service role bypasses RLS and writes through server-side trace logging.
