DROP TABLE IF EXISTS entries;
--> statement-breakpoint
DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'normal',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game TEXT NOT NULL,
  result TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
