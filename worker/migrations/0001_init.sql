CREATE TABLE IF NOT EXISTS solutions (
  id TEXT PRIMARY KEY,
  pid TEXT NULL,
  rel TEXT NULL,
  sig_hash TEXT NOT NULL,
  err_norm TEXT NOT NULL,
  title TEXT NOT NULL,
  env TEXT NOT NULL,
  cause TEXT NOT NULL,
  patch TEXT NOT NULL,
  steps TEXT NOT NULL,
  stars INTEGER NOT NULL DEFAULT 1,
  fails INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  voters TEXT NOT NULL DEFAULT '',
  proofs TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sig_hash ON solutions(sig_hash, verified DESC, stars DESC);
CREATE INDEX IF NOT EXISTS idx_pid ON solutions(pid);

CREATE VIRTUAL TABLE IF NOT EXISTS solutions_fts USING fts5(
  id UNINDEXED,
  title,
  err_norm,
  cause,
  env,
  content='solutions',
  content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS solutions_ai AFTER INSERT ON solutions BEGIN
  INSERT INTO solutions_fts(rowid, id, title, err_norm, cause, env)
  VALUES (new.rowid, new.id, new.title, new.err_norm, new.cause, new.env);
END;

CREATE TRIGGER IF NOT EXISTS solutions_ad AFTER DELETE ON solutions BEGIN
  INSERT INTO solutions_fts(solutions_fts, rowid, id, title, err_norm, cause, env)
  VALUES('delete', old.rowid, old.id, old.title, old.err_norm, old.cause, old.env);
END;

CREATE TRIGGER IF NOT EXISTS solutions_au AFTER UPDATE OF title, err_norm, cause, env ON solutions BEGIN
  INSERT INTO solutions_fts(solutions_fts, rowid, id, title, err_norm, cause, env)
  VALUES('delete', old.rowid, old.id, old.title, old.err_norm, old.cause, old.env);
  INSERT INTO solutions_fts(rowid, id, title, err_norm, cause, env)
  VALUES (new.rowid, new.id, new.title, new.err_norm, new.cause, new.env);
END;
