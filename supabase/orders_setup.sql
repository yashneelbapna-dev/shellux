-- ══════════════════════════════════════════════════════════════
-- SHELLUX — Complete Orders Table Setup
-- Run this ENTIRE script in Supabase SQL Editor
-- Go to: https://supabase.com/dashboard/project/mjbwfxoaeusbxryulure/sql/new
-- ══════════════════════════════════════════════════════════════

-- Enable UUID extension (safe to run even if already enabled)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── CREATE ORDERS TABLE ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id                   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email                TEXT,
  user_name                 TEXT,
  user_phone                TEXT,

  -- Order items (full cart array with name, price, qty, images, model, color)
  items                     JSONB NOT NULL DEFAULT '[]',

  -- Pricing
  subtotal                  INTEGER NOT NULL DEFAULT 0,
  shipping                  INTEGER NOT NULL DEFAULT 0,
  total                     INTEGER NOT NULL,

  -- Delivery address (full object)
  address                   JSONB NOT NULL DEFAULT '{}',

  -- Order status
  status                    TEXT NOT NULL DEFAULT 'confirmed'
                            CHECK (status IN ('pending','confirmed','processing','shipped','delivered','cancelled','payment_failed')),

  -- Payment
  payment_method            TEXT NOT NULL DEFAULT 'cod'
                            CHECK (payment_method IN ('cod','phonepe','upi','card')),
  payment_status            TEXT NOT NULL DEFAULT 'pending'
                            CHECK (payment_status IN ('pending','cod','success','failed')),
  phonepe_transaction_id    TEXT,
  phonepe_merchant_order_id TEXT,

  -- Timestamps
  created_at                TIMESTAMPTZ DEFAULT NOW(),
  updated_at                TIMESTAMPTZ DEFAULT NOW()
);

-- ── ADD MISSING COLUMNS (safe if table already exists) ──────
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_name TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_phone TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cod';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS phonepe_merchant_order_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ── AUTO-UPDATE updated_at TRIGGER ──────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS orders_updated_at ON orders;
CREATE TRIGGER orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── INDEXES ──────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS orders_user_idx     ON orders (user_id);
CREATE INDEX IF NOT EXISTS orders_email_idx    ON orders (user_email);
CREATE INDEX IF NOT EXISTS orders_status_idx   ON orders (status);
CREATE INDEX IF NOT EXISTS orders_created_idx  ON orders (created_at DESC);

-- ── ROW LEVEL SECURITY ───────────────────────────────────────
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

-- Drop old policies first (safe)
DROP POLICY IF EXISTS "Users can view own orders"       ON orders;
DROP POLICY IF EXISTS "Users can create orders"         ON orders;
DROP POLICY IF EXISTS "Admins can manage all orders"    ON orders;
DROP POLICY IF EXISTS "Edge functions can update orders" ON orders;
DROP POLICY IF EXISTS "Allow anon inserts"              ON orders;

-- Users can see their own orders (by user_id OR email)
CREATE POLICY "Users can view own orders" ON orders
  FOR SELECT USING (
    auth.uid() = user_id
    OR user_email = auth.jwt() ->> 'email'
  );

-- Anyone (logged in or not) can place a COD order
CREATE POLICY "Anyone can create orders" ON orders
  FOR INSERT WITH CHECK (true);

-- Users can update their own orders (e.g. cancel)
CREATE POLICY "Users can update own orders" ON orders
  FOR UPDATE USING (auth.uid() = user_id);

-- Admins can do everything (using email check - no profiles dependency)
CREATE POLICY "Admins can manage all orders" ON orders
  FOR ALL USING (
    auth.jwt() ->> 'email' = 'yashneelbapna@gmail.com'
  );

-- Service role (Edge Functions) can update any order
CREATE POLICY "Service role full access" ON orders
  FOR ALL USING (auth.role() = 'service_role');

-- ── VERIFY: show table structure ──────────────────────────────
SELECT 
  column_name, 
  data_type, 
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'orders'
ORDER BY ordinal_position;
