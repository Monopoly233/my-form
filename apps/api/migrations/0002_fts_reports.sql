-- FTS5 virtual table for full-text search on threads + posts
CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
  content,
  title,
  type,        -- 'thread' | 'post'
  ref_id,      -- thread_id or post_id
  thread_id,
  author_username,
  created_at,
  tokenize = 'unicode61'
);

-- Reports table
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL,   -- 'post' | 'thread'
  target_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'resolved' | 'dismissed'
  resolved_by INTEGER REFERENCES users(id),
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status);
CREATE INDEX IF NOT EXISTS reports_target_idx ON reports(target_type, target_id);
