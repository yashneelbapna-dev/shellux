// ══════════════════════════════════════════════════
// SHELLUX — app.js | Supabase + Google Auth + Storefront
// ══════════════════════════════════════════════════

// ── SUPABASE: init ──
const SUPABASE_URL = 'https://mjbwfxoaeusbxryulure.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qYndmeG9hZXVzYnhyeXVsdXJlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE3NTc0MDUsImV4cCI6MjA4NzMzMzQwNX0.x7Ddi96glTUiiGp7SPe8_0YU0lKJcNzHcI6CjX2NUUw';

// ── ADMIN email (auto-set role) ──
const ADMIN_EMAIL = 'yashneelbapna@gmail.com';

let supabaseClient = null;
let currentUser = null;
let cart = JSON.parse(localStorage.getItem('shellux_cart') || '[]');
let wishlist = JSON.parse(localStorage.getItem('shellux_wishlist') || '[]');
let allProducts = [];
let pendingAction = null; // action to resume after login

function initSupabase() {
  if (supabaseClient) return supabaseClient;
  if (!SUPABASE_URL || SUPABASE_URL === 'YOUR_SUPABASE_URL') return null;
  try {
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    window.supabaseClient = supabaseClient;
    return supabaseClient;
  } catch (e) { return null; }
}

// ── SUPABASE: auth state listener ──
async function setupAuthListener() {
  const sb = initSupabase();
  if (!sb) return;

  sb.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN' && session) {
      currentUser = session.user;

      // Upsert profile row
      await sb.from('profiles').upsert({
        id: session.user.id,
        email: session.user.email,
        name: session.user.user_metadata?.full_name || '',
        avatar_url: session.user.user_metadata?.avatar_url || '',
        role: session.user.email === ADMIN_EMAIL ? 'admin' : 'user'
      }, { onConflict: 'id', ignoreDuplicates: false });

      updateNavbarUI(session.user);
      closeAuth();
      await loadCart();

      // Resume pending action after login
      if (pendingAction) { pendingAction(); pendingAction = null; }
    }
    if (event === 'SIGNED_OUT') {
      currentUser = null;
      updateNavbarUI(null);
      clearCartUI();
    }
  });

  // Check existing session on page load
  const { data: { user } } = await sb.auth.getUser();
  if (user) {
    currentUser = user;
    updateNavbarUI(user);
    await loadCart();
  }
}

// ── GOOGLE AUTH: sign in with OAuth ──
async function signInWithGoogle() {
  const sb = initSupabase();
  if (!sb) {
    // Demo mode: show mock login
    mockLogin();
    return;
  }
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + '/index.html',
      queryParams: { access_type: 'offline', prompt: 'consent' }
    }
  });
  if (error) showToast('Login failed: ' + error.message, 'error');
}

async function submitAuth() {
  const email = document.getElementById('auth-email')?.value?.trim();
  const password = document.getElementById('auth-password')?.value;
  const tab = document.getElementById('tab-login')?.classList.contains('active') ? 'login' : 'signup';

  if (!email || !password) { showToast('Enter email and password', 'error'); return; }

  const sb = initSupabase();
  if (!sb) { mockLogin(); return; }

  const btn = document.getElementById('auth-submit');
  btn.textContent = '...'; btn.disabled = true;

  try {
    let result;
    if (tab === 'signup') {
      const name = document.getElementById('auth-name')?.value?.trim();
      result = await sb.auth.signUp({ email, password, options: { data: { full_name: name } } });
      if (!result.error) showToast('Check your email to confirm your account!', 'success');
    } else {
      result = await sb.auth.signInWithPassword({ email, password });
    }
    if (result.error) showToast(result.error.message, 'error');
  } catch (e) { showToast(e.message, 'error'); }

  btn.textContent = tab === 'signup' ? 'Create Account' : 'Sign In';
  btn.disabled = false;
}

async function signOut() {
  const sb = initSupabase();
  if (sb) await sb.auth.signOut();
  currentUser = null;
  cart = []; saveCart();
  updateNavbarUI(null);
  clearCartUI();
  closeProfileDropdown();
  showToast('Signed out', '');
}

// Demo mode login
function mockLogin() {
  currentUser = { id: 'demo_user', email: 'demo@shellux.in', user_metadata: { full_name: 'Demo User', avatar_url: '' } };
  updateNavbarUI(currentUser);
  closeAuth();
  if (pendingAction) { pendingAction(); pendingAction = null; }
  showToast('Demo mode: Signed in as Demo User', 'success');
}

function updateNavbarUI(user) {
  const icon = document.getElementById('profile-icon');
  const img = document.getElementById('profile-img');
  const nameEl = document.getElementById('dropdown-name');
  const adminLink = document.getElementById('admin-link');
  if (!icon) return;
  if (user) {
    if (user.user_metadata?.avatar_url) {
      icon.style.display = 'none';
      img.src = user.user_metadata.avatar_url;
      img.style.display = 'block';
    } else {
      icon.style.display = 'block';
      img.style.display = 'none';
    }
    if (nameEl) nameEl.textContent = user.user_metadata?.full_name || user.email?.split('@')[0] || 'My Account';
    // Show admin link only for admin email
    if (adminLink) adminLink.style.display = (user.email === ADMIN_EMAIL) ? 'block' : 'none';
  } else {
    icon.style.display = 'block';
    img.style.display = 'none';
    if (nameEl) nameEl.textContent = 'My Account';
    if (adminLink) adminLink.style.display = 'none';
  }
}

function openAuth(action = null) {
  pendingAction = action;
  document.getElementById('auth-modal')?.classList.add('open');
}
function closeAuth() { document.getElementById('auth-modal')?.classList.remove('open'); }
function switchAuthTab(tab) {
  const isSignup = tab === 'signup';
  document.getElementById('tab-login').classList.toggle('active', !isSignup);
  document.getElementById('tab-signup').classList.toggle('active', isSignup);
  document.getElementById('signup-name-wrap').style.display = isSignup ? 'flex' : 'none';
  document.getElementById('auth-title').textContent = isSignup ? 'Create Account' : 'Welcome to SHELLUX';
  document.getElementById('auth-submit').textContent = isSignup ? 'Create Account' : 'Sign In';
}

function closeProfileDropdown() {
  document.getElementById('profile-dropdown').style.display = 'none';
}
function openOrderHistory() {
  closeProfileDropdown();
  if (!currentUser) { openAuth(); return; }
  const modal = document.getElementById('orders-modal');
  if (modal) modal.classList.add('open');
  loadOrderHistory();
}

function closeOrderHistory() {
  document.getElementById('orders-modal')?.classList.remove('open');
}

async function loadOrderHistory() {
  const listEl = document.getElementById('orders-list');
  if (!listEl) return;
  listEl.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--text-dim)"><div class="spinner" style="margin:0 auto 1rem"></div>Loading orders...</div>';

  const sb = initSupabase();
  if (!sb || !currentUser) {
    listEl.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--text-dim)">Sign in to view orders</div>';
    return;
  }

  try {
    const { data, error } = await sb.from('orders')
      .select('*')
      .eq('user_id', currentUser.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:3rem 1rem;color:var(--text-dim)">
          <div style="font-size:3rem;margin-bottom:1rem">🛍️</div>
          <div style="font-size:1rem;margin-bottom:.5rem">No orders yet!</div>
          <div style="font-size:.82rem">Your orders will appear here after checkout.</div>
          <button onclick="closeOrderHistory()" style="margin-top:1.5rem;padding:10px 24px;border-radius:100px;background:linear-gradient(135deg,#7c5cfc,#fc5c7d);border:none;color:#fff;font-family:'DM Mono',monospace;font-size:.85rem;cursor:pointer">Shop Now →</button>
        </div>`;
      return;
    }

    const statusColors = { success: '#5cf0b8', confirmed: '#5cf0b8', pending: '#fbb040', failed: '#fc5c7d', shipped: '#7c5cfc', delivered: '#5cf0b8' };
    const statusIcons = { success: '✅', confirmed: '✅', pending: '⏳', failed: '❌', shipped: '🚚', delivered: '📦' };

    listEl.innerHTML = data.map(o => {
      const date = new Date(o.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const status = o.status || o.payment_status || 'pending';
      const color = statusColors[status] || '#8888aa';
      const icon = statusIcons[status] || '📋';
      const items = Array.isArray(o.items) ? o.items : [];

      return `
        <div style="background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:1.25rem;transition:border-color .2s" onmouseenter="this.style.borderColor='rgba(124,92,252,.35)'" onmouseleave="this.style.borderColor='rgba(255,255,255,.08)'">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:.75rem;gap:1rem">
            <div>
              <div style="font-family:'DM Mono',monospace;font-size:.72rem;color:var(--text-dim);margin-bottom:.2rem">ORDER #${(o.id || '').slice(0, 8).toUpperCase()}</div>
              <div style="font-size:.8rem;color:var(--text-dim)">${date}</div>
            </div>
            <div style="text-align:right;flex-shrink:0">
              <div style="font-family:Syne,sans-serif;font-weight:800;font-size:1.1rem">₹${(o.total || 0).toLocaleString('en-IN')}</div>
              <div style="font-size:.78rem;color:${color};font-weight:600">${icon} ${status.toUpperCase()}</div>
            </div>
          </div>
          ${items.length > 0 ? `
          <div style="display:flex;flex-wrap:wrap;gap:.5rem">
            ${items.slice(0, 3).map(i => `
              <div style="display:flex;align-items:center;gap:.5rem;background:rgba(255,255,255,.04);border-radius:8px;padding:.4rem .6rem;font-size:.78rem">
                ${i.images?.[0] ? `<img src="${i.images[0]}" style="width:28px;height:28px;border-radius:6px;object-fit:cover" loading="lazy"/>` : ''}
                <span>${i.name || ''}${i.qty > 1 ? ` ×${i.qty}` : ''}</span>
              </div>`).join('')}
            ${items.length > 3 ? `<div style="font-size:.78rem;color:var(--text-dim);padding:.4rem .6rem">+${items.length - 3} more</div>` : ''}
          </div>` : ''}
          ${o.address?.city ? `<div style="margin-top:.6rem;font-size:.78rem;color:var(--text-dim)">📍 ${o.address.city}${o.address.state ? ', ' + o.address.state : ''}</div>` : ''}
        </div>`;
    }).join('');

  } catch (err) {
    console.error('Order history error:', err);
    listEl.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--text-dim)">⚠️ Could not load orders.<br><span style="font-size:.8rem">${err.message}</span></div>`;
  }
}

// ── MOCK PRODUCT DATA ──
const MOCK_PRODUCTS = [
  { id: '1', name: 'Carbon Armor Case', description: 'Military-grade carbon fiber texture with dual-layer shock absorption. MagSafe compatible. Precision-cut ports.', price: 899, original_price: 1299, brand: 'iPhone', model_compatibility: ['iPhone 15 Pro', 'iPhone 15 Pro Max'], images: ['https://picsum.photos/400/500?random=1', 'https://picsum.photos/400/500?random=11'], colors: ['#1a1a1a', '#7c5cfc', '#fc5c7d'], badge: 'Best Seller', in_stock: true },
  { id: '2', name: 'Crystal Clear Shield', description: 'Ultra-transparent anti-yellowing polycarbonate with reinforced corners. Shows your phone\'s natural beauty.', price: 499, original_price: 799, brand: 'iPhone', model_compatibility: ['iPhone 16', 'iPhone 16 Pro'], images: ['https://picsum.photos/400/500?random=2', 'https://picsum.photos/400/500?random=12'], colors: ['#ffffff', '#c8d8ff', '#ffd6e0'], badge: 'New', in_stock: true },
  { id: '3', name: 'MagSafe Leather Wrap', description: 'Genuine Italian leather with built-in MagSafe magnet array. Ages beautifully. Luxurious hand feel.', price: 1299, original_price: 1799, brand: 'iPhone', model_compatibility: ['iPhone 15 Pro Max', 'iPhone 16 Pro Max'], images: ['https://picsum.photos/400/500?random=3', 'https://picsum.photos/400/500?random=13'], colors: ['#4a2c0a', '#1a1a1a', '#2c1a40'], badge: 'Limited', in_stock: true },
  { id: '4', name: 'Frosted Matte Guard', description: 'Fingerprint-resistant frosted finish with silky matte texture. Slim profile, zero bulk.', price: 399, original_price: 599, brand: 'iPhone', model_compatibility: ['iPhone 14', 'iPhone 14 Plus'], images: ['https://picsum.photos/400/500?random=4', 'https://picsum.photos/400/500?random=14'], colors: ['#e0e0e0', '#7c5cfc', '#5cf0b8'], badge: 'Best Seller', in_stock: true },
  { id: '5', name: 'Neon Edge Bumper', description: 'Bold neon-accented bumper frame with transparent back. SHELLUX glow edges. Wireless charging compatible.', price: 699, original_price: 999, brand: 'iPhone', model_compatibility: ['iPhone 16 Pro', 'iPhone 16'], images: ['https://picsum.photos/400/500?random=5', 'https://picsum.photos/400/500?random=15'], colors: ['#7c5cfc', '#fc5c7d', '#5cf0b8'], badge: 'New', in_stock: true },
  { id: '6', name: 'Ultra Slim Skin', description: 'Paper-thin 0.3mm wrap skin with premium vinyl finish. Perfect for minimalists. Touch of luxury.', price: 299, original_price: 499, brand: 'iPhone', model_compatibility: ['iPhone 13', 'iPhone 13 Pro'], images: ['https://picsum.photos/400/500?random=6', 'https://picsum.photos/400/500?random=16'], colors: ['#1a1a2e', '#2d1b69', '#11998e'], badge: null, in_stock: true },
  { id: '7', name: 'Titanium Shield Pro', description: 'Titanium-alloy reinforced corners. MIL-STD-810G drop protection. Wireless charging & S Pen compatible.', price: 999, original_price: 1499, brand: 'Samsung', model_compatibility: ['Galaxy S24 Ultra', 'Galaxy S23 Ultra'], images: ['https://picsum.photos/400/500?random=7', 'https://picsum.photos/400/500?random=17'], colors: ['#808080', '#1a1a1a', '#4a6741'], badge: 'Best Seller', in_stock: true },
  { id: '8', name: 'Glass Armor Pro', description: 'Tempered glass back with aerospace aluminum frame. Mirror finish. Premium look, ultimate protection.', price: 799, original_price: 1199, brand: 'Samsung', model_compatibility: ['Galaxy S24+', 'Galaxy S24'], images: ['https://picsum.photos/400/500?random=8', 'https://picsum.photos/400/500?random=18'], colors: ['#1a1a1a', '#7c5cfc', '#2c4a7c'], badge: 'New', in_stock: true },
  { id: '9', name: 'Matte Grip Case', description: 'Micro-dot textured grip surface with soft-touch matte finish. Never slips. Camera button protection.', price: 599, original_price: 899, brand: 'Samsung', model_compatibility: ['Galaxy S23', 'Galaxy S23+'], images: ['https://picsum.photos/400/500?random=9', 'https://picsum.photos/400/500?random=19'], colors: ['#2d2d2d', '#6b3fa0', '#fc5c7d'], badge: null, in_stock: true },
  { id: '10', name: 'Clear View Cover', description: 'Full-view clear polycarbonate with notification window. Wake up phone by opening cover. Smart design.', price: 449, original_price: 699, brand: 'Samsung', model_compatibility: ['Galaxy A54', 'Galaxy A34'], images: ['https://picsum.photos/400/500?random=20', 'https://picsum.photos/400/500?random=21'], colors: ['#f0f0f0', '#c8d8ff', '#d4edda'], badge: 'New', in_stock: true },
  { id: '11', name: 'Fold Flex Guard', description: 'Specialized folding protection for Galaxy Fold series. Dual-panel hinge guard. Zero crease interference.', price: 1499, original_price: 1999, brand: 'Samsung', model_compatibility: ['Galaxy Fold 5', 'Galaxy Fold 4'], images: ['https://picsum.photos/400/500?random=22', 'https://picsum.photos/400/500?random=23'], colors: ['#1a1a1a', '#2c4a7c', '#3d1a0a'], badge: 'Limited', in_stock: false },
  { id: '12', name: 'Flip Luxe Case', description: 'Luxury wraparound protection for Galaxy Flip. Hinge guard, full wraparound bumper. Satin finish.', price: 1199, original_price: 1699, brand: 'Samsung', model_compatibility: ['Galaxy Flip 5', 'Galaxy Flip 4'], images: ['https://picsum.photos/400/500?random=24', 'https://picsum.photos/400/500?random=25'], colors: ['#2d1b69', '#7c5cfc', '#fc5c7d'], badge: 'Limited', in_stock: true },
];

const MOCK_REVIEWS = [
  { author: 'Priya M.', rating: 5, text: 'Absolutely love my Carbon Armor case! The quality is insane for this price. Dropped it twice and not a scratch.', product: 'Carbon Armor Case — iPhone 15 Pro', avatar: 'P' },
  { author: 'Rahul K.', rating: 5, text: 'The Titanium Shield Pro is exactly what I needed for my S24 Ultra. Fits perfectly and the glow edges are 🔥', product: 'Titanium Shield Pro — S24 Ultra', avatar: 'R' },
  { author: 'Sneha A.', rating: 5, text: 'Crystal clear and stays that way. No yellowing after 3 months. Highly recommend for iPhone 16 users!', product: 'Crystal Clear Shield — iPhone 16', avatar: 'S' },
  { author: 'Arjun D.', rating: 5, text: 'Delivery was super fast. The MagSafe Leather Wrap feels incredibly premium. Better than Apple original.', product: 'MagSafe Leather Wrap — iPhone 15 Pro Max', avatar: 'A' },
  { author: 'Meera P.', rating: 4, text: 'Looks and feels amazing. The Fold Flex Guard protects my Fold 5 perfectly. Great hinge coverage.', product: 'Fold Flex Guard — Galaxy Fold 5', avatar: 'M' },
];

const IPHONE_MODELS = ['iPhone 11', 'iPhone 12', 'iPhone 13', 'iPhone 13 Pro', 'iPhone 14', 'iPhone 14 Plus', 'iPhone 15', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 16', 'iPhone 16 Pro', 'iPhone 16 Pro Max'];
const SAMSUNG_MODELS = ['Galaxy S21', 'Galaxy S22', 'Galaxy S23', 'Galaxy S23+', 'Galaxy S24', 'Galaxy S24+', 'Galaxy S24 Ultra', 'Galaxy A14', 'Galaxy A34', 'Galaxy A54', 'Galaxy Fold 4', 'Galaxy Fold 5', 'Galaxy Flip 4', 'Galaxy Flip 5'];
const COLOR_NAMES = { '#1a1a1a': 'Midnight Black', '#ffffff': 'Frosted White', '#7c5cfc': 'Deep Violet', '#fc5c7d': 'Sunset Rose', '#5cf0b8': 'Teal Glow', '#c8d8ff': 'Ocean Blue', '#2d1b69': 'Royal Indigo', '#808080': 'Titanium Grey', '#e0e0e0': 'Pearl White', '#4a2c0a': 'Walnut Brown', '#2d2d2d': 'Charcoal', '#ffd6e0': 'Blush', '#f0f0f0': 'Crystal' };

// ── SUPABASE: fetch products ──
async function fetchProducts() {
  const cached = sessionStorage.getItem('shellux_products');
  if (cached) { try { return JSON.parse(cached); } catch (e) { } }

  const sb = initSupabase();
  if (!sb) return MOCK_PRODUCTS;

  try {
    const { data, error } = await sb.from('products').select('*').order('created_at', { ascending: false });
    if (error || !data?.length) return MOCK_PRODUCTS;
    sessionStorage.setItem('shellux_products', JSON.stringify(data));
    return data;
  } catch (e) { return MOCK_PRODUCTS; }
}

// ── RENDER: products grid ──
function renderProducts(products) {
  const grid = document.getElementById('products-grid');
  if (!grid) return;
  grid.innerHTML = products.map((p, i) => `
    <article class="product-card reveal" data-id="${p.id}" onclick="openProductModal('${p.id}')" role="listitem" aria-label="${p.name}" style="animation-delay:${i * .06}s">
      <div class="product-img-wrap">
        ${p.badge ? `<span class="product-badge badge-${p.badge.toLowerCase().replace(' ', '')}>${p.badge}</span>` : ''}
        <button class="wishlist-btn ${wishlist.includes(p.id) ? 'active' : ''}" onclick="toggleWishlist(event,'${p.id}')" aria-label="Wishlist">♥</button>
        <img src="${p.images?.[0] || 'https://picsum.photos/400/500?random=99'}" alt="${p.name}" loading="lazy"/>
        ${!p.in_stock ? '<div style="position:absolute;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-size:.85rem;color:#fff;letter-spacing:.1em">OUT OF STOCK</div>' : ''}
      </div>
      <div class="product-info">
        <span class="product-compat">${(p.model_compatibility || [])[0] || p.brand}</span>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-price-row">
          <span class="product-price">₹${(p.price || 0).toLocaleString('en-IN')}</span>
          ${p.original_price ? `<span class="product-original">₹${p.original_price.toLocaleString('en-IN')}</span>` : ''}
          ${p.original_price ? `<span class="product-discount">${Math.round((1 - p.price / p.original_price) * 100)}% OFF</span>` : ''}
        </div>
        <button class="btn-add-cart" onclick="quickAddToCart(event,'${p.id}')" ${!p.in_stock ? 'disabled style="opacity:.5;cursor:not-allowed"' : ''}>
          🛒 Add to Cart
        </button>
      </div>
    </article>`).join('');
  initReveal();
}

function renderSkeletons() {
  const grid = document.getElementById('products-grid');
  if (!grid) return;
  grid.innerHTML = Array(8).fill('').map(() => `
    <div class="skel-card">
      <div class="skel-img skeleton"></div>
      <div style="padding:1rem"><div class="skel-line skeleton"></div><div class="skel-line skel-line-short skeleton"></div></div>
    </div>`).join('');
}

// ── PRODUCT FILTER ──
let activeFilter = 'all';
function filterProducts(brand) {
  activeFilter = brand;
  document.querySelectorAll('.filter-tab').forEach(t => t.classList.toggle('active', t.dataset.brand === brand));
  const filtered = brand === 'all' ? allProducts : allProducts.filter(p => p.brand === brand);
  renderProducts(filtered);
  document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
}

// ── PRODUCT MODAL ──
let modalQty = 1;
let modalProduct = null;
let selectedColor = null;

function openProductModal(id) {
  const p = allProducts.find(x => x.id === id || x.id === String(id));
  if (!p) return;
  modalProduct = p;
  modalQty = 1;

  document.getElementById('modal-name').textContent = p.name;
  document.getElementById('modal-main-img').src = p.images?.[0] || '';
  document.getElementById('modal-price').textContent = '₹' + (p.price || 0).toLocaleString('en-IN');
  document.getElementById('modal-compat').textContent = (p.model_compatibility || [])[0] || p.brand;
  document.getElementById('modal-desc-text').textContent = p.description || '';
  document.getElementById('qty-val').textContent = '1';

  if (p.original_price) {
    document.getElementById('modal-original').textContent = '₹' + p.original_price.toLocaleString('en-IN');
    document.getElementById('modal-discount').textContent = Math.round((1 - p.price / p.original_price) * 100) + '% OFF';
  } else {
    document.getElementById('modal-original').textContent = '';
    document.getElementById('modal-discount').textContent = '';
  }

  // Thumbnails
  document.getElementById('modal-thumbs').innerHTML = (p.images || []).map((img, i) =>
    `<img src="${img}" class="modal-thumb${i === 0 ? ' active' : ''}" alt="View ${i + 1}" onclick="switchModalImg(this,'${img}')" loading="lazy"/>`).join('');

  // Color swatches
  selectedColor = (p.colors || [])[0] || null;
  document.getElementById('modal-swatches').innerHTML = (p.colors || []).map((c, i) =>
    `<div class="color-swatch${i === 0 ? ' selected' : ''}" style="background:${c}" onclick="selectColor(this,'${c}')" title="${COLOR_NAMES[c] || c}"></div>`).join('');
  document.getElementById('color-label-txt').textContent = selectedColor ? (COLOR_NAMES[selectedColor] || selectedColor) : '';

  // Brand/model selects
  const brandSel = document.getElementById('modal-brand-select');
  brandSel.value = p.brand;
  updateModalModels(p.brand, (p.model_compatibility || [])[0]);

  document.getElementById('product-modal-overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeProductModal() {
  document.getElementById('product-modal-overlay').classList.remove('open');
  document.body.style.overflow = '';
}

function switchModalImg(el, src) {
  document.getElementById('modal-main-img').src = src;
  document.querySelectorAll('.modal-thumb').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
}

function selectColor(el, color) {
  selectedColor = color;
  document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('color-label-txt').textContent = COLOR_NAMES[color] || color;
}

function onModalBrandChange() {
  const brand = document.getElementById('modal-brand-select').value;
  updateModalModels(brand);
}

function updateModalModels(brand, preselect = null) {
  const models = brand === 'iPhone' ? IPHONE_MODELS : SAMSUNG_MODELS;
  const sel = document.getElementById('modal-model-select');
  sel.innerHTML = `<option value="">Select Model</option>` + models.map(m =>
    `<option value="${m}" ${m === preselect ? 'selected' : ''}>${m}</option>`).join('');
}

function toggleAccordion(id) {
  document.getElementById(id).classList.toggle('open');
}

// ── CART LOGIC ──
function requireAuth(action) {
  if (currentUser) { action(); return; }
  openAuth(action);
  showToast('Please sign in to continue', '');
}

function quickAddToCart(e, id) {
  e.stopPropagation();
  const p = allProducts.find(x => x.id === String(id));
  if (!p) return;
  requireAuth(() => {
    addToCart(p, 1, selectedColor, (p.model_compatibility || [])[0]);
    ripple(e);
  });
}

function addToCart(product, qty = 1, color = null, model = null) {
  const existing = cart.find(i => i.id === product.id && i.selectedColor === color && i.selectedModel === model);
  if (existing) { existing.qty += qty; }
  else { cart.push({ ...product, qty, selectedColor: color, selectedModel: model }); }
  saveCart();
  updateCartUI();
  showToast(`${product.name} added to cart! 🛒`, 'success');
  openCartSidebar();
}

function removeFromCart(id) {
  cart = cart.filter(i => i.id !== id);
  saveCart(); updateCartUI();
}

function updateQty(id, delta) {
  const item = cart.find(i => i.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) removeFromCart(id);
  else { saveCart(); updateCartUI(); }
}

function saveCart() {
  localStorage.setItem('shellux_cart', JSON.stringify(cart));
  updateCartBadge();
  syncCartToSupabase();
}

async function syncCartToSupabase() {
  const sb = initSupabase();
  if (!sb || !currentUser) return;
  try {
    // ── SUPABASE: sync cart ──
    await sb.from('cart_items').delete().eq('user_id', currentUser.id);
    if (cart.length > 0) {
      await sb.from('cart_items').insert(cart.map(i => ({
        user_id: currentUser.id, product_id: i.id,
        quantity: i.qty, color: i.selectedColor, model: i.selectedModel
      })));
    }
  } catch (e) { }
}

async function loadCart() {
  const sb = initSupabase();
  if (!sb || !currentUser) return;
  try {
    const { data } = await sb.from('cart_items').select('*, products(*)').eq('user_id', currentUser.id);
    if (data?.length) {
      cart = data.map(i => ({ ...i.products, qty: i.quantity, selectedColor: i.color, selectedModel: i.model }));
      saveCart(); updateCartUI();
    }
  } catch (e) { }
}

function updateCartUI() {
  const list = document.getElementById('cart-items-list');
  const footer = document.getElementById('cart-footer');
  if (!list) return;

  updateCartBadge();

  if (!cart.length) {
    list.innerHTML = '<div class="cart-empty"><div class="cart-empty-icon">🛍️</div><span>Your cart is empty</span><span style="font-size:.8rem">Add items to get started!</span></div>';
    footer.style.display = 'none';
    return;
  }

  list.innerHTML = cart.map(i => `
    <div class="cart-item">
      <img class="cart-item-img" src="${i.images?.[0] || ''}" alt="${i.name}" loading="lazy"/>
      <div class="cart-item-info">
        <div class="cart-item-name">${i.name}</div>
        <div class="cart-item-meta">${i.selectedModel || i.brand}${i.selectedColor ? ' · <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + i.selectedColor + '"></span>' : ''}</div>
        <div class="cart-item-price">₹${(i.price * i.qty).toLocaleString('en-IN')}</div>
        <div class="cart-item-qty-controls">
          <button class="cart-qty-btn" onclick="updateQty('${i.id}',-1)">−</button>
          <span class="cart-qty-val">${i.qty}</span>
          <button class="cart-qty-btn" onclick="updateQty('${i.id}',1)">+</button>
          <button class="cart-remove-btn" onclick="removeFromCart('${i.id}')">✕ Remove</button>
        </div>
      </div>
    </div>`).join('');

  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = subtotal >= 499 ? 0 : 49;
  document.getElementById('cart-subtotal').textContent = '₹' + subtotal.toLocaleString('en-IN');
  document.getElementById('cart-shipping').textContent = shipping === 0 ? 'FREE ✓' : '₹' + shipping;
  document.getElementById('cart-total').textContent = '₹' + (subtotal + shipping).toLocaleString('en-IN');
  const note = document.getElementById('cart-shipping-note');
  if (subtotal < 499) note.textContent = `Add ₹${499 - subtotal} more for free shipping!`;
  else note.textContent = '';
  footer.style.display = 'block';
}

function clearCartUI() { cart = []; saveCart(); updateCartUI(); }

function updateCartBadge() {
  const badge = document.getElementById('cart-badge');
  if (!badge) return;
  const count = cart.reduce((s, i) => s + i.qty, 0);
  badge.textContent = count;
  badge.style.display = count > 0 ? 'flex' : 'none';
}

function openCartSidebar() {
  document.getElementById('cart-overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeCartSidebar() {
  document.getElementById('cart-overlay').classList.remove('open');
  document.body.style.overflow = '';
}

// ── WISHLIST ──
function toggleWishlist(e, id) {
  e.stopPropagation();
  requireAuth(() => {
    if (wishlist.includes(id)) wishlist = wishlist.filter(x => x !== id);
    else wishlist.push(id);
    localStorage.setItem('shellux_wishlist', JSON.stringify(wishlist));
    const btn = e.currentTarget;
    btn.classList.toggle('active', wishlist.includes(id));
    showToast(wishlist.includes(id) ? 'Added to wishlist ♥' : 'Removed from wishlist', '');
  });
}

// ── SEARCH ──
let searchDebounce = null;
function openSearch() {
  document.getElementById('search-overlay').classList.add('open');
  setTimeout(() => document.getElementById('search-input').focus(), 50);
}
function closeSearch() {
  document.getElementById('search-overlay').classList.remove('open');
  document.getElementById('search-input').value = '';
  document.getElementById('search-results').innerHTML = '';
}

function handleSearch(query) {
  if (!query.trim()) { document.getElementById('search-results').innerHTML = ''; return; }
  const q = query.toLowerCase();
  const results = allProducts.filter(p =>
    p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q) ||
    (p.model_compatibility || []).some(m => m.toLowerCase().includes(q)));
  const container = document.getElementById('search-results');
  if (!results.length) { container.innerHTML = '<div class="search-no-results">No results for "' + query + '"</div>'; return; }
  container.innerHTML = results.map(p => `
    <div class="search-result-item" onclick="closeSearch();openProductModal('${p.id}')">
      <img class="search-result-img" src="${p.images?.[0] || ''}" alt="${p.name}" loading="lazy"/>
      <div>
        <div class="search-result-name">${p.name}</div>
        <div style="font-size:.75rem;color:var(--text-dim)">${(p.model_compatibility || [])[0] || p.brand}</div>
        <div class="search-result-price">₹${(p.price || 0).toLocaleString('en-IN')}</div>
      </div>
    </div>`).join('');
}

// ── CATEGORIES BAR ──
function renderCategoriesBar() {
  const bar = document.getElementById('categories-bar');
  if (!bar) return;
  const chips = ['All Cases', 'iPhone 16 Pro Max', 'iPhone 15 Pro', 'Galaxy S24 Ultra', 'Galaxy Fold 5', 'Galaxy Flip 5', 'Budget Picks'];
  bar.innerHTML = chips.map(c => `<button class="category-chip">${c}</button>`).join('');
}

// ── REVIEWS ──
function renderReviews() {
  const track = document.getElementById('reviews-track');
  if (!track) return;
  track.innerHTML = MOCK_REVIEWS.map(r => `
    <div class="review-card">
      <div class="review-stars">${'★'.repeat(r.rating)}</div>
      <div class="review-text">"${r.text}"</div>
      <div class="review-author">${r.author}</div>
      <div class="review-product">${r.product}</div>
    </div>`).join('');
}

// ── STATS COUNT-UP ──
function initCountUp() {
  const targets = document.querySelectorAll('.stat-number');
  const observer = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      observer.unobserve(e.target);
      const el = e.target;
      const end = parseFloat(el.dataset.target);
      const dec = parseInt(el.dataset.decimals || '0');
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      let start = 0; const dur = 2000; const step = 16;
      const timer = setInterval(() => {
        start += (end / (dur / step));
        if (start >= end) { start = end; clearInterval(timer); }
        el.textContent = prefix + (dec ? start.toFixed(dec) : Math.floor(start).toLocaleString('en-IN')) + suffix;
      }, step);
    });
  }, { threshold: .5 });
  targets.forEach(t => observer.observe(t));
}

// ── SCROLL REVEAL ──
function initReveal() {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); } });
  }, { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

// ── SCROLL EFFECTS ──
function initScrollEffects() {
  const progress = document.getElementById('scroll-progress');
  const navbar = document.getElementById('navbar');
  window.addEventListener('scroll', () => {
    const pct = (window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100;
    if (progress) progress.style.width = pct + '%';
    if (navbar) navbar.classList.toggle('scrolled', window.scrollY > 80);
  }, { passive: true });
}

// ── HERO 3D TILT ──
function initHeroTilt() {
  const tilt = document.getElementById('phone-tilt');
  const visual = document.getElementById('hero-visual');
  if (!visual || !tilt) return;
  visual.addEventListener('mousemove', e => {
    const rect = visual.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - .5;
    const y = (e.clientY - rect.top) / rect.height - .5;
    tilt.style.transform = `rotateY(${x * 20}deg) rotateX(${-y * 15}deg)`;
  });
  visual.addEventListener('mouseleave', () => { tilt.style.transform = 'rotateY(0) rotateX(0)'; });
}

// ── RIPPLE ──
function ripple(e) {
  const btn = e.currentTarget;
  const r = document.createElement('span');
  const rect = btn.getBoundingClientRect();
  r.className = 'ripple';
  r.style.cssText = `width:${rect.width}px;height:${rect.width}px;left:${e.clientX - rect.left - rect.width / 2}px;top:${e.clientY - rect.top - rect.width / 2}px`;
  btn.style.position = 'relative'; btn.style.overflow = 'hidden';
  btn.appendChild(r);
  setTimeout(() => r.remove(), 700);
}

// ── TOAST ──
function showToast(msg, type = '') {
  const c = document.getElementById('toast-container');
  if (!c) return;
  const t = document.createElement('div');
  const icons = { success: '✅', error: '❌', '': 'ℹ️' };
  t.className = 'toast ' + type;
  t.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// ── NEWSLETTER ──
function subscribeNewsletter() {
  const email = document.getElementById('newsletter-email');
  if (!email?.value || !email.value.includes('@')) { showToast('Enter a valid email', 'error'); return; }
  showToast('🎉 Subscribed! Welcome to SHELLUX.', 'success');
  email.value = '';
}

// ── HAMBURGER ──
function initHamburger() {
  const ham = document.getElementById('hamburger');
  const menu = document.getElementById('mobile-menu');
  if (!ham || !menu) return;
  ham.addEventListener('click', () => {
    ham.classList.toggle('open');
    menu.classList.toggle('open');
    document.body.style.overflow = menu.classList.contains('open') ? 'hidden' : '';
  });
  menu.querySelectorAll('.mob-link').forEach(l => l.addEventListener('click', () => {
    ham.classList.remove('open'); menu.classList.remove('open'); document.body.style.overflow = '';
  }));
}

// ── PROFLE DROPDOWN ──
function initProfileDropdown() {
  const btn = document.getElementById('profile-btn');
  const drop = document.getElementById('profile-dropdown');
  if (!btn || !drop) return;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!currentUser) { openAuth(); return; }
    drop.style.display = drop.style.display === 'none' ? 'block' : 'none';
  });
  document.addEventListener('click', () => { drop.style.display = 'none'; });
  drop.addEventListener('click', e => e.stopPropagation());
}

// ── GLOBAL EXPOSE ──
window.signInWithGoogle = signInWithGoogle;
window.signOut = signOut;
window.submitAuth = submitAuth;
window.switchAuthTab = switchAuthTab;
window.openAuth = openAuth;
window.closeAuth = closeAuth;
window.openProductModal = openProductModal;
window.filterProducts = filterProducts;
window.quickAddToCart = quickAddToCart;
window.addToCart = addToCart;
window.removeFromCart = removeFromCart;
window.updateQty = updateQty;
window.toggleWishlist = toggleWishlist;
window.openCartSidebar = openCartSidebar;
window.closeCartSidebar = closeCartSidebar;
window.closeProductModal = closeProductModal;
window.onModalBrandChange = onModalBrandChange;
window.switchModalImg = switchModalImg;
window.selectColor = selectColor;
window.toggleAccordion = toggleAccordion;
window.openSearch = openSearch;
window.closeSearch = closeSearch;
window.subscribeNewsletter = subscribeNewsletter;
window.openOrderHistory = openOrderHistory;
window.closeOrderHistory = closeOrderHistory;
window.loadOrderHistory = loadOrderHistory;
window.handleSearch = handleSearch;
window.initSupabase = initSupabase;
window.showToast = showToast;

// ── BOOT ──
document.addEventListener('DOMContentLoaded', async () => {
  initScrollEffects();
  initHeroTilt();
  initHamburger();
  initProfileDropdown();
  renderCategoriesBar();
  renderReviews();
  initCountUp();

  // Event listeners
  document.getElementById('search-btn')?.addEventListener('click', openSearch);
  document.getElementById('cart-btn')?.addEventListener('click', () => requireAuth(openCartSidebar));
  document.getElementById('cart-close')?.addEventListener('click', closeCartSidebar);
  document.getElementById('cart-overlay')?.addEventListener('click', e => { if (e.target === document.getElementById('cart-overlay') || e.target.classList.contains('cart-overlay')) { } });
  document.querySelector('.cart-overlay')?.addEventListener('click', e => { if (e.target === e.currentTarget) closeCartSidebar(); });
  document.getElementById('modal-close')?.addEventListener('click', closeProductModal);
  document.getElementById('product-modal-overlay')?.addEventListener('click', e => { if (e.target.id === 'product-modal-overlay') closeProductModal(); });
  document.getElementById('wishlist-nav-btn')?.addEventListener('click', () => requireAuth(() => showToast('Wishlist: ' + wishlist.length + ' items', '')));

  document.getElementById('qty-minus')?.addEventListener('click', () => { if (modalQty > 1) { modalQty--; document.getElementById('qty-val').textContent = modalQty; } });
  document.getElementById('qty-plus')?.addEventListener('click', () => { modalQty++; document.getElementById('qty-val').textContent = modalQty; });

  document.getElementById('modal-add-cart')?.addEventListener('click', () => {
    if (!modalProduct) return;
    requireAuth(() => {
      const model = document.getElementById('modal-model-select').value;
      addToCart(modalProduct, modalQty, selectedColor, model);
      closeProductModal();
    });
  });

  document.getElementById('modal-buy-now')?.addEventListener('click', () => {
    if (!modalProduct) return;
    requireAuth(() => {
      const model = document.getElementById('modal-model-select').value;
      addToCart(modalProduct, modalQty, selectedColor, model);
      closeProductModal();
      window.location.href = 'checkout.html';
    });
  });

  document.getElementById('search-input')?.addEventListener('input', e => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => handleSearch(e.target.value), 250);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSearch(); closeProductModal(); closeCartSidebar(); closeAuth(); } });

  // Filter tabs
  document.querySelectorAll('.filter-tab').forEach(t => t.addEventListener('click', () => filterProducts(t.dataset.brand)));

  // ── SUPABASE: fetch products ──
  renderSkeletons();
  allProducts = await fetchProducts();
  renderProducts(allProducts);

  // ── GOOGLE AUTH: setup listener ──
  setupAuthListener();

  updateCartUI();
});
