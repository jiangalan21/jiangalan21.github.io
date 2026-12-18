-- One row per event. Pageviews (type 'pv') are updated in place with time on page when the visitor leaves.
CREATE TABLE events (
  id          TEXT PRIMARY KEY,
  ts          INTEGER NOT NULL,          -- unix ms
  day         TEXT NOT NULL,             -- YYYY-MM-DD (UTC)
  type        TEXT NOT NULL,             -- 'pv' pageview, 'ev' custom event
  name        TEXT,                      -- custom event name
  path        TEXT NOT NULL,
  referrer    TEXT,                      -- referring host, NULL for direct / internal
  visitor     TEXT NOT NULL,             -- daily-salted hash, rotates every day
  country     TEXT,
  browser     TEXT,
  os          TEXT,
  device      TEXT,
  duration_ms INTEGER,                   -- visible time on page
  interacted  INTEGER NOT NULL DEFAULT 0,
  props       TEXT,                      -- JSON for custom events
  is_bot      INTEGER NOT NULL DEFAULT 0,
  bot_reason  TEXT
);
CREATE INDEX events_ts ON events (ts);
CREATE INDEX events_visitor_ts ON events (visitor, ts);
