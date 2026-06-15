-- 0012_coach_semantic_memory.sql
-- Semantic memory store for cross-session recall.

CREATE TABLE IF NOT EXISTS coach_memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  memory_type TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  importance INT NOT NULL DEFAULT 1,
  confidence INT NOT NULL DEFAULT 1,
  embedding JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw JSONB NOT NULL DEFAULT '{}'::jsonb,
  access_count INT NOT NULL DEFAULT 0,
  last_accessed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coach_memory_items_user_created_at
  ON coach_memory_items(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_coach_memory_items_user_session
  ON coach_memory_items(user_id, source_session_id);

ALTER TABLE coach_memory_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users read own coach semantic memory" ON coach_memory_items;
CREATE POLICY "users read own coach semantic memory" ON coach_memory_items
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "users manage own coach semantic memory" ON coach_memory_items;
CREATE POLICY "users manage own coach semantic memory" ON coach_memory_items
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Service role bypasses RLS and writes memory through server routes.
