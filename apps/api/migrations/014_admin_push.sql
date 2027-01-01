-- Phones and computers that asked to be told about new orders (web push subscriptions of staff).
CREATE TABLE IF NOT EXISTS admin_push (
  endpoint   TEXT PRIMARY KEY,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
