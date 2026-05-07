CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO site_settings (key, value) VALUES
  ('home_title', '🏠 论坛首页'),
  ('home_description', '欢迎来到论坛！在这里分享你的想法、问题和内容。');
