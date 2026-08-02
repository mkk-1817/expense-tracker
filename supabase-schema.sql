-- Expense Tracker Supabase Database Schema

-- 1. Settings Table
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Insert default currency
INSERT INTO settings (key, value)
VALUES ('currency', '$')
ON CONFLICT (key) DO NOTHING;

-- 2. Categories Table
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  budget NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default categories
INSERT INTO categories (id, name, budget)
VALUES 
  ('cat_rent', 'Rent', 1200),
  ('cat_groc', 'Groceries', 400),
  ('cat_eat', 'Eating out', 180),
  ('cat_trans', 'Transport', 120),
  ('cat_util', 'Utilities', 150),
  ('cat_fun', 'Fun', 100)
ON CONFLICT (id) DO NOTHING;

-- 3. Expenses Table
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  amount NUMERIC NOT NULL,
  note TEXT,
  cat_id TEXT,
  date TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
CREATE INDEX IF NOT EXISTS idx_expenses_cat_id ON expenses(cat_id);

-- 5. Row Level Security (RLS) Policies for Anon API Access
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public settings policy" ON settings;
CREATE POLICY "Public settings policy" ON settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public categories policy" ON categories;
CREATE POLICY "Public categories policy" ON categories FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public expenses policy" ON expenses;
CREATE POLICY "Public expenses policy" ON expenses FOR ALL USING (true) WITH CHECK (true);
