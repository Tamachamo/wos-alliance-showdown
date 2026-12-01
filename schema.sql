-- ホワサバ同盟争覇戦 戦力管理＆シミュレーター D1スキーマ
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  opponent_name TEXT NOT NULL DEFAULT '',
  ally_name TEXT NOT NULL DEFAULT '味方同盟',
  data_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rooms_updated_at ON rooms(updated_at DESC);
