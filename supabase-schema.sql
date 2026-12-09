-- Expense Tracker Supabase Database Schema

-- 1. Settings Table
CREATE TABLE IF NOT EXISTS settings (
  phone TEXT NOT NULL DEFAULT 'default',
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (phone, key)
);

-- 2. Categories Table
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  budget NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Accounts Table
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Bank',
  balance NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Subscriptions Table
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  cat_id TEXT,
  mode TEXT NOT NULL DEFAULT 'UPI',
  due_day INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Savings Goals Table
CREATE TABLE IF NOT EXISTS savings_goals (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  target_amount NUMERIC NOT NULL,
  saved_amount NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Expenses Table
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL DEFAULT 'default',
  amount NUMERIC NOT NULL,
  note TEXT,
  type TEXT NOT NULL DEFAULT 'outflow',
  mode TEXT NOT NULL DEFAULT 'UPI',
  cat_id TEXT,
  from_account TEXT,
  to_account TEXT,
  tags TEXT,
  date TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_categories_phone ON categories(phone);
CREATE INDEX IF NOT EXISTS idx_accounts_phone ON accounts(phone);
CREATE INDEX IF NOT EXISTS idx_subscriptions_phone ON subscriptions(phone);
CREATE INDEX IF NOT EXISTS idx_savings_goals_phone ON savings_goals(phone);
CREATE INDEX IF NOT EXISTS idx_expenses_phone_date ON expenses(phone, date);
CREATE INDEX IF NOT EXISTS idx_expenses_cat_id ON expenses(cat_id);

-- 8. Row Level Security (RLS)
-- NOTE: For multi-tenant production deployments using Supabase directly from the browser,
-- integrate Supabase Auth and replace these permissive policies with `auth.uid()` checks,
-- or route all traffic through the authenticated Express/Prisma backend (`server.js`).
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public settings policy" ON settings;
CREATE POLICY "Public settings policy" ON settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public categories policy" ON categories;
CREATE POLICY "Public categories policy" ON categories FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public accounts policy" ON accounts;
CREATE POLICY "Public accounts policy" ON accounts FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public subscriptions policy" ON subscriptions;
CREATE POLICY "Public subscriptions policy" ON subscriptions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public savings_goals policy" ON savings_goals;
CREATE POLICY "Public savings_goals policy" ON savings_goals FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public expenses policy" ON expenses;
CREATE POLICY "Public expenses policy" ON expenses FOR ALL USING (true) WITH CHECK (true);
