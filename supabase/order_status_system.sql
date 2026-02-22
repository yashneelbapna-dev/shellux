-- ══════════════════════════════════════════════════════════════
-- SHELLUX — Order Status System Setup
-- Run this in Supabase SQL Editor
-- ══════════════════════════════════════════════════════════════

-- 1. Ensure columns exist and update constraints
-- First, drop the check constraint if it exists (names varies, but by default it's often orders_status_check)
DO $$ 
BEGIN 
    ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
EXCEPTION 
    WHEN others THEN NULL; 
END $$;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'ordered',
  ADD COLUMN IF NOT EXISTS status_history JSONB DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS customer_email TEXT,
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS estimated_delivery DATE;

-- Now apply the updated check constraint (including cancelled)
ALTER TABLE orders 
  ADD CONSTRAINT orders_status_check 
  CHECK (status IN ('ordered','confirmed','packed','shipped','out_for_delivery','delivered','cancelled','pending'));

-- 2. Create order_status_logs table
CREATE TABLE IF NOT EXISTS order_status_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  updated_by TEXT DEFAULT 'system',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Enable RLS and Policies for logs
ALTER TABLE order_status_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own order logs" ON order_status_logs;
CREATE POLICY "Users can view own order logs"
  ON order_status_logs FOR SELECT
  USING (
    order_id IN (SELECT id FROM orders WHERE user_id = auth.uid()) 
    OR 
    order_id IN (SELECT id FROM orders WHERE customer_email = auth.jwt() ->> 'email')
  );

DROP POLICY IF EXISTS "Admins can view all logs" ON order_status_logs;
CREATE POLICY "Admins can view all logs"
  ON order_status_logs FOR ALL
  USING (
    auth.jwt() ->> 'email' = 'yashneelbapna@gmail.com'
  );

-- 4. Postgres function for appending status history
CREATE OR REPLACE FUNCTION append_status_history(order_id UUID, new_status TEXT, note TEXT)
RETURNS JSONB AS $$
DECLARE
  current_history JSONB;
BEGIN
  SELECT status_history INTO current_history FROM orders WHERE id = order_id;
  IF current_history IS NULL THEN
    current_history := '[]'::jsonb;
  END IF;
  RETURN current_history || jsonb_build_object(
    'status', new_status,
    'note', note,
    'timestamp', NOW()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
