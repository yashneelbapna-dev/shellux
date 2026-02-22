-- ══════════════════════════════════════════════════
-- SHELLUX — Supabase Database Schema
-- Run this in your Supabase SQL Editor
-- ══════════════════════════════════════════════════

-- ── Enable UUID extension ──
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── PROFILES TABLE ──────────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  name TEXT,
  avatar_url TEXT,
  wishlist UUID[] DEFAULT '{}',
  role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, email, name)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── CATEGORIES TABLE ─────────────────────────────────
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO categories (name, slug, icon) VALUES
  ('All Cases', 'all', '📱'),
  ('iPhone', 'iphone', '🍎'),
  ('Samsung', 'samsung', '🌀')
ON CONFLICT (slug) DO NOTHING;

-- ── PRODUCTS TABLE ───────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  price INTEGER NOT NULL,
  original_price INTEGER,
  brand TEXT NOT NULL CHECK (brand IN ('iPhone', 'Samsung')),
  model_compatibility TEXT[] DEFAULT '{}',
  images TEXT[] DEFAULT '{}',
  colors TEXT[] DEFAULT '{}',
  badge TEXT CHECK (badge IN ('New', 'Best Seller', 'Limited') OR badge IS NULL),
  in_stock BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Full-text search index
CREATE INDEX IF NOT EXISTS products_fts_idx ON products
  USING GIN (to_tsvector('english', name || ' ' || COALESCE(description, '') || ' ' || brand));

-- ── CART ITEMS TABLE ─────────────────────────────────
CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
  quantity INTEGER DEFAULT 1 CHECK (quantity > 0),
  color TEXT,
  model TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, product_id, model, color)
);

-- ── ORDERS TABLE ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  items JSONB NOT NULL DEFAULT '[]',
  total INTEGER NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','confirmed','shipped','delivered','cancelled')),
  address JSONB DEFAULT '{}',
  phonepe_transaction_id TEXT UNIQUE,
  payment_status TEXT DEFAULT 'pending' CHECK (payment_status IN ('pending','success','failed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for PhonePe transaction lookups
CREATE INDEX IF NOT EXISTS orders_txn_idx ON orders (phonepe_transaction_id);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);

-- ── SETTINGS TABLE ───────────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO settings (key, value) VALUES
  ('store_name', 'SHELLUX'),
  ('free_shipping_threshold', '499'),
  ('banner_message', 'Free shipping above ₹499 🚀')
ON CONFLICT (key) DO NOTHING;

-- ══════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS)
-- ══════════════════════════════════════════════════

-- ── PROFILES RLS ──
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Admins can view all profiles" ON profiles
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ── PRODUCTS RLS ──
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view products" ON products
  FOR SELECT USING (TRUE);

CREATE POLICY "Admins can manage products" ON products
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ── CATEGORIES RLS ──
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view categories" ON categories
  FOR SELECT USING (TRUE);

-- ── CART ITEMS RLS ──
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own cart" ON cart_items
  FOR ALL USING (auth.uid() = user_id);

-- ── ORDERS RLS ──
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own orders" ON orders
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create orders" ON orders
  FOR INSERT WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "Admins can manage all orders" ON orders
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Edge functions can update orders" ON orders
  FOR UPDATE USING (TRUE);

-- ── SETTINGS RLS ──
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view settings" ON settings
  FOR SELECT USING (TRUE);

CREATE POLICY "Admins can update settings" ON settings
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ══════════════════════════════════════════════════
-- SEED SAMPLE PRODUCTS
-- ══════════════════════════════════════════════════
INSERT INTO products (name, description, price, original_price, brand, model_compatibility, images, colors, badge, in_stock)
VALUES
  ('Carbon Armor Case','Military-grade carbon fiber texture with dual-layer shock absorption. MagSafe compatible.',899,1299,'iPhone',ARRAY['iPhone 15 Pro','iPhone 15 Pro Max'],ARRAY['https://picsum.photos/400/500?random=1','https://picsum.photos/400/500?random=11'],ARRAY['#1a1a1a','#7c5cfc','#fc5c7d'],'Best Seller',TRUE),
  ('Crystal Clear Shield','Ultra-transparent anti-yellowing polycarbonate with reinforced corners.',499,799,'iPhone',ARRAY['iPhone 16','iPhone 16 Pro'],ARRAY['https://picsum.photos/400/500?random=2','https://picsum.photos/400/500?random=12'],ARRAY['#ffffff','#c8d8ff','#ffd6e0'],'New',TRUE),
  ('MagSafe Leather Wrap','Genuine Italian leather with built-in MagSafe magnet array. Luxurious feel.',1299,1799,'iPhone',ARRAY['iPhone 15 Pro Max','iPhone 16 Pro Max'],ARRAY['https://picsum.photos/400/500?random=3'],ARRAY['#4a2c0a','#1a1a1a','#2c1a40'],'Limited',TRUE),
  ('Frosted Matte Guard','Fingerprint-resistant frosted finish with silky matte texture.',399,599,'iPhone',ARRAY['iPhone 14','iPhone 14 Plus'],ARRAY['https://picsum.photos/400/500?random=4'],ARRAY['#e0e0e0','#7c5cfc','#5cf0b8'],'Best Seller',TRUE),
  ('Neon Edge Bumper','Bold neon-accented bumper frame with transparent back. SHELLUX glow edges.',699,999,'iPhone',ARRAY['iPhone 16 Pro','iPhone 16'],ARRAY['https://picsum.photos/400/500?random=5'],ARRAY['#7c5cfc','#fc5c7d','#5cf0b8'],'New',TRUE),
  ('Ultra Slim Skin','Paper-thin 0.3mm wrap skin with premium vinyl finish.',299,499,'iPhone',ARRAY['iPhone 13','iPhone 13 Pro'],ARRAY['https://picsum.photos/400/500?random=6'],ARRAY['#1a1a2e','#2d1b69','#11998e'],NULL,TRUE),
  ('Titanium Shield Pro','Titanium-alloy reinforced corners. MIL-STD-810G drop protection rating.',999,1499,'Samsung',ARRAY['Galaxy S24 Ultra','Galaxy S23 Ultra'],ARRAY['https://picsum.photos/400/500?random=7'],ARRAY['#808080','#1a1a1a','#4a6741'],'Best Seller',TRUE),
  ('Glass Armor Pro','Tempered glass back with aerospace aluminum frame. Mirror finish.',799,1199,'Samsung',ARRAY['Galaxy S24+','Galaxy S24'],ARRAY['https://picsum.photos/400/500?random=8'],ARRAY['#1a1a1a','#7c5cfc','#2c4a7c'],'New',TRUE),
  ('Matte Grip Case','Micro-dot textured grip surface with soft-touch matte finish.',599,899,'Samsung',ARRAY['Galaxy S23','Galaxy S23+'],ARRAY['https://picsum.photos/400/500?random=9'],ARRAY['#2d2d2d','#6b3fa0','#fc5c7d'],NULL,TRUE),
  ('Clear View Cover','Full-view clear polycarbonate cover with notification window.',449,699,'Samsung',ARRAY['Galaxy A54','Galaxy A34'],ARRAY['https://picsum.photos/400/500?random=20'],ARRAY['#f0f0f0','#c8d8ff','#d4edda'],'New',TRUE),
  ('Fold Flex Guard','Specialized folding case for Galaxy Fold series. Dual-panel protection.',1499,1999,'Samsung',ARRAY['Galaxy Fold 5','Galaxy Fold 4'],ARRAY['https://picsum.photos/400/500?random=22'],ARRAY['#1a1a1a','#2c4a7c','#3d1a0a'],'Limited',FALSE),
  ('Flip Luxe Case','Wraparound luxury case for Flip series with hinge guard.',1199,1699,'Samsung',ARRAY['Galaxy Flip 5','Galaxy Flip 4'],ARRAY['https://picsum.photos/400/500?random=24'],ARRAY['#2d1b69','#7c5cfc','#fc5c7d'],'Limited',TRUE)
ON CONFLICT DO NOTHING;
