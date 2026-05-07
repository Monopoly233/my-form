-- Migrate existing admins to superadmin
UPDATE users SET role = 'superadmin' WHERE role = 'admin';

-- Category moderators junction table
CREATE TABLE IF NOT EXISTS category_moderators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, category_id)
);
