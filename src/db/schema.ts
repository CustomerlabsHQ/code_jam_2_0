export const SCHEMA = `
CREATE TABLE IF NOT EXISTS organisers (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id            TEXT PRIMARY KEY,
  organiser_id  TEXT NOT NULL REFERENCES organisers(id),
  name          TEXT NOT NULL,
  starts_at     TEXT NOT NULL,
  capacity      INTEGER NOT NULL CHECK (capacity > 0),
  price_minor   INTEGER NOT NULL CHECK (price_minor > 0),
  currency      TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_by_organiser ON events (organiser_id);

CREATE TABLE IF NOT EXISTS bookings (
  id            TEXT PRIMARY KEY,
  event_id      TEXT NOT NULL REFERENCES events(id),
  buyer_email   TEXT NOT NULL,
  seats         INTEGER NOT NULL CHECK (seats > 0),
  status        TEXT NOT NULL CHECK (status IN ('held','confirmed')),
  amount_minor  INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency      TEXT NOT NULL,
  charge_id     TEXT,
  expires_at    TEXT,
  created_at    TEXT NOT NULL,
  confirmed_at  TEXT
);
CREATE INDEX IF NOT EXISTS bookings_by_event ON bookings (event_id);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key              TEXT PRIMARY KEY,
  request_hash     TEXT NOT NULL,
  booking_id       TEXT NOT NULL,
  response_status  INTEGER,
  response_body    TEXT,
  created_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox (
  id            TEXT PRIMARY KEY,
  type          TEXT NOT NULL,
  payload       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed')),
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,
  created_at    TEXT NOT NULL,
  processed_at  TEXT
);
CREATE INDEX IF NOT EXISTS outbox_by_status ON outbox (status);
`;
