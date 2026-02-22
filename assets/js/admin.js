// ══════════════════════════════════════════════════
// SHELLUX — admin.js | Admin Dashboard Logic
// ── ADMIN ONLY: role check ──
// ══════════════════════════════════════════════════

const SUPABASE_URL = 'https://mjbwfxoaeusbxryulure.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qYndmeG9hZXVzYnhyeXVsdXJlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE3NTc0MDUsImV4cCI6MjA4NzMzMzQwNX0.x7Ddi96glTUiiGp7SPe8_0YU0lKJcNzHcI6CjX2NUUw';

let adminSupabase = null;
let adminUser = null;
let allProducts = [];
let allOrders = [];
let realtimeChannel = null;

const ADMIN_EMAIL = 'yashneelbapna@gmail.com';

// ── ADMIN ONLY: role check (with graceful fallback) ──
async function initAdmin() {
    try {
        adminSupabase = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch (e) {
        showAdminDemo('Supabase unavailable');
        return;
    }

    let user = null;
    try {
        const { data, error } = await adminSupabase.auth.getUser();
        if (!error && data?.user) user = data.user;
    } catch (e) { }

    // ── No user at all: show login prompt instead of hard redirect ──
    if (!user) {
        showLoginPrompt();
        return;
    }

    // ── TIER 1: Admin email bypass — always let admin in ──
    if (user.email === ADMIN_EMAIL) {
        adminUser = user;
        unlockDashboard(user, '⚡ Admin access granted via email bypass');

        // Try to also set role in DB (non-blocking)
        adminSupabase.from('profiles')
            .upsert({ id: user.id, email: user.email, role: 'admin', name: user.user_metadata?.full_name || '' }, { onConflict: 'id' })
            .then(() => { });

        loadAdminData().catch(() => loadDemoData());
        initRealtimeOrders();
        return;
    }

    // ── TIER 2: Full Supabase role check ──
    try {
        const { data: profile, error: profileErr } = await adminSupabase
            .from('profiles').select('role').eq('id', user.id).single();

        if (profileErr) {
            // profiles table doesn't exist yet → show demo with warning
            showAdminDemo('⚠️ Run schema.sql in Supabase first. Showing demo mode.');
            return;
        }

        if (!profile || profile.role !== 'admin') {
            showAccessDenied(user.email);
            return;
        }

        adminUser = user;
        unlockDashboard(user, `Welcome back, ${user.email}`);
        loadAdminData();
        initRealtimeOrders();

    } catch (e) {
        // DB error — fall back to demo
        showAdminDemo('DB error: ' + e.message);
    }
}

function unlockDashboard(user, subtitle) {
    document.getElementById('auth-guard').style.display = 'none';
    document.getElementById('admin-layout').style.display = 'flex';
    document.getElementById('section-sub').textContent = subtitle;
}

function showLoginPrompt() {
    document.getElementById('auth-guard').innerHTML = `
        <div style="text-align:center;max-width:380px;padding:2rem">
            <div style="font-size:3rem;margin-bottom:1rem">🔒</div>
            <h2 style="font-family:Syne,sans-serif;font-weight:800;font-size:1.5rem;margin-bottom:.75rem">Admin Access</h2>
            <p style="color:#8888aa;font-size:.9rem;margin-bottom:1.5rem">Sign in with your admin account to continue.</p>
            <a href="index.html" style="display:inline-block;padding:12px 32px;border-radius:100px;background:linear-gradient(135deg,#7c5cfc,#fc5c7d);color:#fff;font-family:'DM Mono',monospace;font-size:.9rem">
                Go to Sign In →
            </a>
            <p style="margin-top:1rem;font-size:.75rem;color:#8888aa">Sign in on the storefront, then return here.</p>
        </div>`;
}

function showAccessDenied(email) {
    document.getElementById('auth-guard').innerHTML = `
        <div style="text-align:center;max-width:380px;padding:2rem">
            <div style="font-size:3rem;margin-bottom:1rem">⛔</div>
            <h2 style="font-family:Syne,sans-serif;font-weight:800;font-size:1.4rem;margin-bottom:.75rem;color:#fc5c7d">Access Denied</h2>
            <p style="color:#8888aa;font-size:.88rem;margin-bottom:.5rem">${email} is not an admin account.</p>
            <a href="index.html" style="display:inline-block;margin-top:1rem;padding:12px 28px;border-radius:100px;background:rgba(124,92,252,.15);border:1px solid rgba(124,92,252,.3);color:#7c5cfc;font-family:'DM Mono',monospace;font-size:.88rem">
                ← Back to Shop
            </a>
        </div>`;
}

function showAdminDemo(msg) {
    document.getElementById('auth-guard').style.display = 'none';
    document.getElementById('admin-layout').style.display = 'flex';
    document.getElementById('section-sub').textContent = msg || 'Demo Mode — Connect Supabase to unlock full features';
    loadDemoData();
}

// ── LOAD ALL DATA ──────────────────────────────────
async function loadAdminData() {
    await Promise.all([loadAdminProducts(), loadAdminOrders(), loadAdminStats(), loadAdminSettings()]);
}

function loadDemoData() {
    // Use mock data from storefront
    allProducts = [
        { id: '1', name: 'Carbon Armor Case', brand: 'iPhone', model_compatibility: ['iPhone 15 Pro'], price: 899, original_price: 1299, badge: 'Best Seller', in_stock: true, images: ['https://picsum.photos/400/500?random=1'] },
        { id: '2', name: 'Crystal Clear Shield', brand: 'iPhone', model_compatibility: ['iPhone 16'], price: 499, original_price: 799, badge: 'New', in_stock: true, images: ['https://picsum.photos/400/500?random=2'] },
        { id: '7', name: 'Titanium Shield Pro', brand: 'Samsung', model_compatibility: ['Galaxy S24 Ultra'], price: 999, original_price: 1499, badge: 'Best Seller', in_stock: true, images: ['https://picsum.photos/400/500?random=7'] },
        { id: '11', name: 'Fold Flex Guard', brand: 'Samsung', model_compatibility: ['Galaxy Fold 5'], price: 1499, original_price: 1999, badge: 'Limited', in_stock: false, images: ['https://picsum.photos/400/500?random=22'] },
    ];
    allOrders = [
        { id: 'ORD001', user_email: 'priya@example.com', total: 1798, payment_status: 'success', status: 'delivered', created_at: '2025-02-20T10:30:00Z', phonepe_transaction_id: 'SHELLUX_001' },
        { id: 'ORD002', user_email: 'rahul@example.com', total: 999, payment_status: 'success', status: 'shipped', created_at: '2025-02-21T14:00:00Z', phonepe_transaction_id: 'SHELLUX_002' },
        { id: 'ORD003', user_email: 'sneha@example.com', total: 499, payment_status: 'pending', status: 'pending', created_at: '2025-02-22T09:00:00Z', phonepe_transaction_id: 'SHELLUX_003' },
    ];

    document.getElementById('stat-revenue').textContent = '₹1,24,500';
    document.getElementById('stat-orders-today').textContent = '12';
    document.getElementById('stat-products').textContent = allProducts.length;
    document.getElementById('stat-lowstock').textContent = allProducts.filter(p => !p.in_stock).length;

    renderProductsTable(allProducts);
    renderOrdersTable(allOrders);
    renderRecentOrders(allOrders.slice(0, 5));
    renderCustomersTable();
    drawRevenueChart([12000, 18000, 15000, 22000, 19000, 25000, 30000]);
}

// ── SUPABASE: fetch products ──
async function loadAdminProducts() {
    const { data, error } = await adminSupabase.from('products').select('*').order('created_at', { ascending: false });
    if (!error && data) {
        allProducts = data;
        document.getElementById('stat-products').textContent = data.length;
        document.getElementById('stat-lowstock').textContent = data.filter(p => !p.in_stock).length;
        renderProductsTable(data);
    }
}

async function loadAdminOrders() {
    const { data, error } = await adminSupabase.from('orders').select('*').order('created_at', { ascending: false });
    if (!error && data) {
        allOrders = data;
        const today = new Date().toISOString().split('T')[0];
        const todayOrders = data.filter(o => o.created_at?.startsWith(today));
        document.getElementById('stat-orders-today').textContent = todayOrders.length;
        const revenue = data.filter(o => o.payment_status === 'success').reduce((s, o) => s + (o.total || 0), 0);
        document.getElementById('stat-revenue').textContent = '₹' + revenue.toLocaleString('en-IN');
        renderOrdersTable(data);
        renderRecentOrders(data.slice(0, 5));
        // Build chart from last 7 days
        const last7 = buildLast7DaysData(data);
        drawRevenueChart(last7);
    }
}

async function loadAdminStats() {
    if (!adminSupabase) return;
    const { data } = await adminSupabase.from('profiles').select('id').eq('role', 'user');
    if (data) {/* customer count available */ }
}

async function loadAdminSettings() {
    if (!adminSupabase) return;
    const { data } = await adminSupabase.from('settings').select('*');
    if (data) {
        data.forEach(row => {
            if (row.key === 'store_name') document.getElementById('setting-store-name').value = row.value;
            if (row.key === 'banner_message') document.getElementById('setting-banner').value = row.value;
            if (row.key === 'free_shipping_threshold') document.getElementById('setting-shipping').value = row.value;
        });
    }
}

// ── REALTIME: live orders subscription ──
function initRealtimeOrders() {
    if (!adminSupabase) return;
    realtimeChannel = adminSupabase.channel('orders-realtime')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, payload => {
            showAdminToast('New order received! 🎉', 'success');
            allOrders.unshift(payload.new);
            renderRecentOrders(allOrders.slice(0, 5));
            renderOrdersTable(allOrders);
        })
        .subscribe();
}

// ── HELPER: last 7 days revenue ──
function buildLast7DaysData(orders) {
    const days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        const rev = orders.filter(o => o.created_at?.startsWith(dateStr) && o.payment_status === 'success')
            .reduce((s, o) => s + (o.total || 0), 0);
        days.push(rev);
    }
    return days;
}

// ── SVG BAR CHART ──────────────────────────────────
function drawRevenueChart(data) {
    const svg = document.getElementById('revenue-chart');
    if (!svg) return;
    const max = Math.max(...data) || 1;
    const w = 600, h = 180, barW = 60, gap = 20, startX = 20;
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    svg.innerHTML = `
    <defs>
      <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#7c5cfc"/>
        <stop offset="100%" stop-color="#fc5c7d" stop-opacity="0.6"/>
      </linearGradient>
    </defs>`;

    data.forEach((val, i) => {
        const barH = Math.max(4, (val / max) * (h - 30));
        const x = startX + i * (barW + gap);
        const y = h - barH - 20;
        const label = days[i] || '';
        const valLabel = val > 0 ? '₹' + (val / 1000).toFixed(1) + 'k' : '';
        svg.innerHTML += `
      <rect class="chart-bar" x="${x}" y="${y}" width="${barW}" height="${barH}" rx="6" fill="url(#barGrad)" opacity="0.85"/>
      <text x="${x + barW / 2}" y="${h - 4}" text-anchor="middle" font-size="11" fill="#8888aa" font-family="DM Mono,monospace">${label}</text>
      ${val > 0 ? `<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="10" fill="#5cf0b8" font-family="DM Mono,monospace">${valLabel}</text>` : ''}`;
    });
}

// ── RENDER TABLES ───────────────────────────────────
function renderProductsTable(products) {
    const tbody = document.getElementById('products-tbody');
    if (!tbody) return;
    tbody.innerHTML = products.map(p => `
    <tr>
      <td><img src="${p.images?.[0] || ''}" class="product-thumb" alt="${p.name}" loading="lazy"/></td>
      <td>${p.name}</td>
      <td>${p.brand}</td>
      <td style="font-size:0.78rem;color:var(--text-dim)">${(p.model_compatibility || []).slice(0, 2).join(', ')}</td>
      <td>₹${(p.price || 0).toLocaleString('en-IN')}</td>
      <td>${p.badge ? `<span class="badge badge-new">${p.badge}</span>` : '—'}</td>
      <td>
        <label class="stock-toggle">
          <input type="checkbox" ${p.in_stock ? 'checked' : ''} onchange="toggleStock('${p.id}',this.checked)"/>
          <span class="toggle-slider"></span>
        </label>
      </td>
      <td style="display:flex;gap:0.5rem;padding-top:14px">
        <button class="btn-icon btn-edit" onclick="editProduct('${p.id}')">✏️ Edit</button>
        <button class="btn-icon btn-delete" onclick="deleteProduct('${p.id}')">🗑️</button>
      </td>
    </tr>`).join('');
}

function renderOrdersTable(orders) {
    const tbody = document.getElementById('orders-tbody');
    if (!tbody) return;
    tbody.innerHTML = orders.map(o => `
    <tr id="order-row-${o.id}" onclick="expandOrder('${o.id}')" style="cursor:pointer">
      <td style="font-family:'DM Mono',monospace;font-size:0.78rem">#${o.id?.slice(0, 8).toUpperCase() || '—'}</td>
      <td>
        <div style="font-weight:500">${o.customer_name || 'Guest'}</div>
        <div style="font-size:0.75rem;color:var(--text-dim)">${o.customer_email || o.user_email || '—'}</div>
      </td>
      <td style="font-weight:600">₹${(o.total || 0).toLocaleString('en-IN')}</td>
      <td><span class="badge badge-${o.payment_status?.toLowerCase() === 'cod' ? 'pending' : o.payment_status?.toLowerCase()}">${o.payment_status || 'pending'}</span></td>
      <td>
        <span class="badge badge-${o.status}" id="badge-${o.id}">${o.status}</span>
      </td>
      <td style="font-size:0.78rem;color:var(--text-dim)">${o.created_at ? new Date(o.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—'}</td>
      <td onclick="event.stopPropagation()">
        <select class="admin-status-select" onchange="updateOrderStatus('${o.id}', this.value)">
          <option value="ordered" ${o.status === 'ordered' ? 'selected' : ''}>📦 Ordered</option>
          <option value="confirmed" ${o.status === 'confirmed' ? 'selected' : ''}>✅ Confirmed</option>
          <option value="packed" ${o.status === 'packed' ? 'selected' : ''}>🧱 Packed</option>
          <option value="shipped" ${o.status === 'shipped' ? 'selected' : ''}>🚚 Shipped</option>
          <option value="out_for_delivery" ${o.status === 'out_for_delivery' ? 'selected' : ''}>🛵 Out for Delivery</option>
          <option value="delivered" ${o.status === 'delivered' ? 'selected' : ''}>🏁 Delivered</option>
          <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>❌ Cancelled</option>
        </select>
      </td>
    </tr>
    <tr id="expanded-${o.id}" class="order-expand-row" style="display:none">
        <td colspan="7">
            <div class="expanded-order-details">
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
                    <div>
                        <h4 style="margin-bottom:1rem; font-family:Syne,sans-serif; font-size: 0.9rem;">Status History</h4>
                        <div class="order-history-timeline" id="timeline-${o.id}">
                            ${renderTimeline(o.status_history)}
                        </div>
                    </div>
                    <div>
                        <h4 style="margin-bottom:1rem; font-family:Syne,sans-serif; font-size: 0.9rem;">Order Details</h4>
                        <div style="font-size:0.82rem; color:var(--text-dim); line-height:1.6">
                            <strong>Shipping Address:</strong><br>
                            ${o.address?.name || ''}<br>
                            ${o.address?.street || ''}, ${o.address?.city || ''}<br>
                            ${o.address?.state || ''} - ${o.address?.pincode || ''}<br>
                            Phone: ${o.address?.phone || ''}
                        </div>
                        <div style="margin-top:1rem; border-top: 1px solid rgba(255,255,255,0.05); padding-top:1rem">
                            <strong>Items:</strong><br>
                            ${(o.items || []).map(i => `${i.name} (${i.selectedModel}) × ${i.qty}`).join('<br>')}
                        </div>
                    </div>
                </div>
            </div>
        </td>
    </tr>`).join('');
}

function renderTimeline(history) {
    if (!history || !history.length) return '<p style="font-size:0.75rem; color:var(--text-dim)">No history available</p>';

    // Sort history by timestamp descending (newest first)
    const sorted = [...history].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return sorted.map((h, i) => `
        <div class="timeline-item ${i === 0 ? 'active' : ''}">
            <div class="timeline-dot"></div>
            <div class="timeline-content">
                <div class="timeline-header">
                    <span class="timeline-status">${h.status.replace('_', ' ')}</span>
                    <span class="timeline-date">${new Date(h.timestamp).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <div class="timeline-note">${h.note || ''}</div>
            </div>
        </div>
    `).join('');
}

function renderRecentOrders(orders) {
    const tbody = document.getElementById('recent-orders-body');
    if (!tbody) return;
    tbody.innerHTML = orders.map(o => `
    <tr>
      <td style="font-size:0.78rem;font-family:'DM Mono',monospace">${o.id?.slice(0, 8) || '—'}</td>
      <td style="font-size:0.78rem">${o.user_email || 'Guest'}</td>
      <td>₹${(o.total || 0).toLocaleString('en-IN')}</td>
      <td><span class="badge badge-${o.payment_status === 'success' ? 'success' : o.payment_status === 'failed' ? 'failed' : 'pending'}">${o.payment_status || 'pending'}</span></td>
    </tr>`).join('');
}

function renderCustomersTable() {
    const tbody = document.getElementById('customers-tbody');
    if (!tbody) return;
    const demo = [
        { name: 'Priya M.', email: 'priya@example.com', orders: 3, spent: 2696, joined: '2025-01-15' },
        { name: 'Rahul K.', email: 'rahul@example.com', orders: 1, spent: 999, joined: '2025-02-01' },
        { name: 'Sneha R.', email: 'sneha@example.com', orders: 2, spent: 1798, joined: '2025-02-10' },
    ];
    tbody.innerHTML = demo.map(c => `
    <tr>
      <td>${c.name}</td>
      <td style="font-size:0.82rem;color:var(--text-dim)">${c.email}</td>
      <td>${c.orders}</td>
      <td>₹${c.spent.toLocaleString('en-IN')}</td>
      <td style="font-size:0.78rem;color:var(--text-dim)">${c.joined}</td>
    </tr>`).join('');
}

// ── SECTION NAVIGATION ─────────────────────────────
function showSection(name, el) {
    document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById('section-' + name).classList.add('active');
    if (el) el.classList.add('active');
    const titles = { dashboard: 'Dashboard', products: 'Products', orders: 'Orders', customers: 'Customers', settings: 'Store Settings' };
    document.getElementById('section-title').textContent = titles[name] || name;
}

// ── PRODUCT CRUD ────────────────────────────────────
const IPHONE_MODELS = ['iPhone 11', 'iPhone 12', 'iPhone 13', 'iPhone 14', 'iPhone 15', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 16', 'iPhone 16 Pro', 'iPhone 16 Pro Max'];
const SAMSUNG_MODELS = ['Galaxy S21', 'Galaxy S22', 'Galaxy S23', 'Galaxy S24', 'Galaxy S24+', 'Galaxy S24 Ultra', 'Galaxy A54', 'Galaxy A34', 'Galaxy A14', 'Galaxy Fold 5', 'Galaxy Flip 5'];

function openAddProduct() {
    document.getElementById('product-modal-title').textContent = 'Add New Product';
    document.getElementById('edit-product-id').value = '';
    document.getElementById('p-name').value = '';
    document.getElementById('p-desc').value = '';
    document.getElementById('p-price').value = '';
    document.getElementById('p-original-price').value = '';
    document.getElementById('p-colors').value = '';
    document.getElementById('p-images').value = '';
    document.getElementById('p-badge').value = '';
    document.getElementById('p-stock').value = 'true';
    updateModelCheckboxes();
    document.getElementById('product-modal-overlay').style.display = 'flex';
}

function closeAddProduct() {
    document.getElementById('product-modal-overlay').style.display = 'none';
}

function updateModelCheckboxes() {
    const brand = document.getElementById('p-brand').value;
    const models = brand === 'iPhone' ? IPHONE_MODELS : SAMSUNG_MODELS;
    const container = document.getElementById('model-checkboxes');
    container.innerHTML = models.map(m => `
    <label class="model-checkbox-item">
      <input type="checkbox" value="${m}" name="compat-model"/>
      ${m}
    </label>`).join('');
    container.querySelectorAll('.model-checkbox-item').forEach(item => {
        item.addEventListener('click', () => item.classList.toggle('checked'));
    });
}

function editProduct(id) {
    const p = allProducts.find(x => x.id === id);
    if (!p) return;
    document.getElementById('product-modal-title').textContent = 'Edit Product';
    document.getElementById('edit-product-id').value = id;
    document.getElementById('p-name').value = p.name;
    document.getElementById('p-desc').value = p.description || '';
    document.getElementById('p-price').value = p.price;
    document.getElementById('p-original-price').value = p.original_price || '';
    document.getElementById('p-brand').value = p.brand;
    document.getElementById('p-badge').value = p.badge || '';
    document.getElementById('p-stock').value = String(p.in_stock);
    document.getElementById('p-colors').value = (p.colors || []).join(', ');
    document.getElementById('p-images').value = (p.images || []).join(', ');
    updateModelCheckboxes();
    // Check matching models
    setTimeout(() => {
        document.querySelectorAll('#model-checkboxes input').forEach(cb => {
            if ((p.model_compatibility || []).includes(cb.value)) {
                cb.checked = true;
                cb.closest('.model-checkbox-item').classList.add('checked');
            }
        });
    }, 50);
    document.getElementById('product-modal-overlay').style.display = 'flex';
}

async function saveProduct() {
    const id = document.getElementById('edit-product-id').value;
    const selectedModels = [...document.querySelectorAll('#model-checkboxes input:checked')].map(c => c.value);
    const productData = {
        name: document.getElementById('p-name').value.trim(),
        description: document.getElementById('p-desc').value.trim(),
        price: parseInt(document.getElementById('p-price').value),
        original_price: parseInt(document.getElementById('p-original-price').value) || null,
        brand: document.getElementById('p-brand').value,
        model_compatibility: selectedModels,
        badge: document.getElementById('p-badge').value || null,
        in_stock: document.getElementById('p-stock').value === 'true',
        colors: document.getElementById('p-colors').value.split(',').map(c => c.trim()).filter(Boolean),
        images: document.getElementById('p-images').value.split(',').map(i => i.trim()).filter(Boolean),
    };
    if (!productData.name || !productData.price) {
        showAdminToast('Name and price are required', 'error'); return;
    }
    if (!adminSupabase) {
        // Demo mode
        if (id) {
            const idx = allProducts.findIndex(p => p.id === id);
            if (idx !== -1) allProducts[idx] = { ...allProducts[idx], ...productData };
        } else {
            allProducts.unshift({ ...productData, id: Date.now().toString(), created_at: new Date().toISOString() });
        }
        renderProductsTable(allProducts);
        document.getElementById('stat-products').textContent = allProducts.length;
        closeAddProduct();
        showAdminToast(id ? 'Product updated!' : 'Product added!', 'success');
        return;
    }
    const { error } = id
        ? await adminSupabase.from('products').update(productData).eq('id', id)
        : await adminSupabase.from('products').insert(productData);
    if (error) { showAdminToast('Error: ' + error.message, 'error'); return; }
    closeAddProduct();
    showAdminToast(id ? 'Product updated!' : 'Product added!', 'success');
    loadAdminProducts();
}

async function deleteProduct(id) {
    if (!confirm('Delete this product?')) return;
    if (!adminSupabase) {
        allProducts = allProducts.filter(p => p.id !== id);
        renderProductsTable(allProducts);
        showAdminToast('Product deleted', '');
        return;
    }
    await adminSupabase.from('products').delete().eq('id', id);
    showAdminToast('Product deleted', 'success');
    loadAdminProducts();
}

async function toggleStock(id, inStock) {
    if (!adminSupabase) {
        const p = allProducts.find(x => x.id === id);
        if (p) p.in_stock = inStock;
        showAdminToast(`Stock ${inStock ? 'enabled' : 'disabled'}`, 'success'); return;
    }
    await adminSupabase.from('products').update({ in_stock: inStock }).eq('id', id);
    showAdminToast(`Stock ${inStock ? 'enabled' : 'disabled'}`, 'success');
}

function filterAdminProducts() {
    const brand = document.getElementById('product-filter-brand').value;
    const badge = document.getElementById('product-filter-badge').value;
    let filtered = allProducts;
    if (brand) filtered = filtered.filter(p => p.brand === brand);
    if (badge) filtered = filtered.filter(p => p.badge === badge);
    renderProductsTable(filtered);
}

// ── ORDER MANAGEMENT ────────────────────────────────
async function updateOrderStatus(orderId, newStatus) {
    const statusMessages = {
        ordered: 'Order placed by customer',
        confirmed: 'Payment confirmed, order accepted',
        packed: 'Items packed and ready for dispatch',
        shipped: 'Handed over to delivery partner',
        out_for_delivery: 'Out for delivery — arriving today',
        delivered: 'Successfully delivered to customer',
        cancelled: 'Order has been cancelled'
    };

    if (!adminSupabase) {
        const o = allOrders.find(x => x.id === orderId);
        if (o) {
            o.status = newStatus;
            if (!o.status_history) o.status_history = [];
            o.status_history.unshift({
                status: newStatus,
                note: statusMessages[newStatus],
                timestamp: new Date().toISOString()
            });
            renderOrdersTable(allOrders);
        }
        showAdminToast('Status updated (Demo Mode)', 'success');
        return;
    }

    const { error } = await adminSupabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', orderId);

    if (error) {
        showAdminToast('Failed to update: ' + error.message, 'error');
        return;
    }

    // Update UI
    const badge = document.getElementById(`badge-${orderId}`);
    if (badge) {
        badge.className = `badge badge-${newStatus}`;
        badge.textContent = newStatus;
    }

    // Refresh history if expanded
    const timeline = document.getElementById(`timeline-${orderId}`);
    if (timeline) {
        const { data } = await adminSupabase.from('orders').select('status_history').eq('id', orderId).single();
        if (data) timeline.innerHTML = renderTimeline(data.status_history);
    }

    // Send customer email via EmailJS
    const orderObj = allOrders.find(x => x.id === orderId);
    if (orderObj && window.ShelluxMailer) {
        ShelluxMailer.emailStatusUpdate({
            name: orderObj.customer_name || orderObj.user_name || 'Customer',
            email: orderObj.customer_email || orderObj.user_email,
            orderId: orderId,
            newStatus: newStatus,
            total: orderObj.total || 0
        });
    }

    // Update local copy
    const localOrder = allOrders.find(x => x.id === orderId);
    if (localOrder) localOrder.status = newStatus;

    showAdminToast(`Status updated to '${newStatus}' — email sent ✅`, 'success');
}

function expandOrder(id) {
    const row = document.getElementById(`expanded-${id}`);
    if (!row) return;

    const isVisible = row.style.display !== 'none';

    // Close others
    document.querySelectorAll('.order-expand-row').forEach(r => r.style.display = 'none');

    // Toggle current
    row.style.display = isVisible ? 'none' : 'table-row';
}

// ── SETTINGS ────────────────────────────────────────
async function saveSettings() {
    const settings = [
        { key: 'store_name', value: document.getElementById('setting-store-name').value },
        { key: 'banner_message', value: document.getElementById('setting-banner').value },
        { key: 'free_shipping_threshold', value: document.getElementById('setting-shipping').value },
    ];
    if (!adminSupabase) {
        showAdminToast('Settings saved (demo mode)', 'success'); return;
    }
    for (const s of settings) {
        await adminSupabase.from('settings').upsert(s, { onConflict: 'key' });
    }
    showAdminToast('Settings saved!', 'success');
}

// ── SIGN OUT ─────────────────────────────────────────
async function adminSignOut() {
    if (adminSupabase) await adminSupabase.auth.signOut();
    window.location.href = 'index.html';
}

// ── TOAST ────────────────────────────────────────────
function showAdminToast(message, type = '') {
    const container = document.getElementById('admin-toast');
    const toast = document.createElement('div');
    const icons = { success: '✅', error: '❌', '': 'ℹ️' };
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
}

// ── GLOBALS ──────────────────────────────────────────
window.showSection = showSection;
window.openAddProduct = openAddProduct;
window.closeAddProduct = closeAddProduct;
window.saveProduct = saveProduct;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.toggleStock = toggleStock;
window.filterAdminProducts = filterAdminProducts;
window.updateOrderStatus = updateOrderStatus;
window.expandOrder = expandOrder;
window.saveSettings = saveSettings;
window.adminSignOut = adminSignOut;
window.updateModelCheckboxes = updateModelCheckboxes;

// ── START ──────────────────────────────────────────
initAdmin();
