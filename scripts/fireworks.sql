CREATE TABLE IF NOT EXISTS firework_total (id INTEGER PRIMARY KEY CHECK (id=1), total INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO firework_total (id,total) VALUES (1,0);
CREATE TABLE IF NOT EXISTS firework_events (event_id TEXT PRIMARY KEY);
CREATE TRIGGER IF NOT EXISTS count_firework AFTER INSERT ON firework_events
BEGIN UPDATE firework_total SET total=total+1 WHERE id=1; END;
CREATE TABLE IF NOT EXISTS firework_places (
  event_id TEXT PRIMARY KEY, house TEXT NOT NULL, country TEXT NOT NULL, province TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS firework_groups (
  house TEXT NOT NULL, country TEXT NOT NULL, province TEXT NOT NULL, total INTEGER NOT NULL,
  PRIMARY KEY (house,country,province)
);
CREATE TRIGGER IF NOT EXISTS group_firework AFTER INSERT ON firework_places
BEGIN
  INSERT OR IGNORE INTO firework_events(event_id) VALUES(NEW.event_id);
  INSERT INTO firework_groups VALUES(NEW.house,NEW.country,NEW.province,1)
  ON CONFLICT(house,country,province) DO UPDATE SET total=total+1;
END;
CREATE TABLE IF NOT EXISTS firework_live (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL UNIQUE,
  pattern TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
