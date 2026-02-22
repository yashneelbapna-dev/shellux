-- ══════════════════════════════════════════════════
-- SHELLUX — Quick Patch SQL (Run in Supabase SQL Editor)
-- This adds missing columns and sets admin role
-- ══════════════════════════════════════════════════

-- Add missing columns to orders table (safe — won't error if they exist)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS phonepe_merchant_order_id TEXT;

-- Set admin role for yashneelbapna@gmail.com
UPDATE profiles SET role = 'admin' WHERE email = 'yashneelbapna@gmail.com';

-- If profile doesn't exist yet, insert it (will be updated when user logs in)
INSERT INTO profiles (id, email, role)
SELECT id, email, 'admin'
FROM auth.users
WHERE email = 'yashneelbapna@gmail.com'
ON CONFLICT (id) DO UPDATE SET role = 'admin';

-- Verify
SELECT id, email, role FROM profiles WHERE email = 'yashneelbapna@gmail.com';
