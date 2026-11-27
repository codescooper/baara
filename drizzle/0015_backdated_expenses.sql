CREATE TABLE backdated_expenses (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  submitted_by TEXT NOT NULL,
  occurred_on TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft','pending','approved','rejected')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  review_note TEXT
);
CREATE INDEX backdated_expenses_owner_date ON backdated_expenses(owner_id, occurred_on DESC);
CREATE INDEX backdated_expenses_status ON backdated_expenses(status, recorded_at);
