// ══════════════════════════════════════════════════
// SHELLUX — phonepe.js | PhonePe Payment Gateway
// ══════════════════════════════════════════════════

const EDGE_FN_URL = 'https://mjbwfxoaeusbxryulure.supabase.co/functions/v1';

// ═══════════════════════════════════════════════════
// INITIATE PAYMENT — calls Edge Function → redirects to PhonePe
// ═══════════════════════════════════════════════════
async function initiatePhonePePayment(orderData) {
  const btn = document.getElementById('pay-btn');
  const setBtn = (html, disabled) => {
    if (btn) { btn.innerHTML = html; btn.disabled = disabled; }
  };

  setBtn('<div class="spinner-inline"></div> Connecting to PhonePe...', true);

  try {
    const sb = window.supabaseClient;
    const userId = window.currentUser?.id || null;

    // 1. Save pending order to Supabase
    let orderId = `TEMP_${Date.now()}`;
    if (sb) {
      try {
        const { data: order, error } = await sb.from('orders').insert({
          user_id: userId,
          user_email: orderData.email || window.currentUser?.email || '',
          items: orderData.items || [],
          total: Math.round(orderData.total),
          address: orderData.address || {},
          payment_status: 'pending',
          status: 'pending'
        }).select().single();
        if (!error && order) orderId = order.id;
      } catch (e) {
        console.warn('Order save skipped:', e.message);
      }
    }

    // 2. Get auth token for Edge Function
    let token = '';
    if (sb) {
      try {
        const { data } = await sb.auth.getSession();
        token = data?.session?.access_token || '';
      } catch (e) { }
    }

    // 3. Call Edge Function
    setBtn('<div class="spinner-inline"></div> Opening PhonePe...', true);
    const res = await fetch(`${EDGE_FN_URL}/create-phonepe-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        orderId,
        amount: Math.round(orderData.total * 100), // rupees → paise
        userId,
        mobile: orderData.phone || ''
      })
    });

    const json = await res.json();

    if (!res.ok || json.error) {
      throw new Error(json.error || `Server error ${res.status}`);
    }

    if (!json.redirectUrl) {
      throw new Error('No payment URL received from PhonePe');
    }

    // 4. Redirect to PhonePe payment page
    window.location.href = json.redirectUrl;

  } catch (err) {
    console.error('PhonePe payment error:', err);
    setBtn('<span class="phonepe-icon">₱</span> Pay Securely with PhonePe', false);
    showPaymentError(err.message);
  }
}

// ════════════════════════════════════════
// VERIFY PAYMENT (called by success page)
// ════════════════════════════════════════
async function verifyPayment(merchantOrderId, orderId) {
  const sb = window.supabaseClient;
  if (!merchantOrderId) {
    showSuccessPage(orderId, 'N/A', 0);
    return;
  }

  try {
    const res = await fetch(`${EDGE_FN_URL}/verify-phonepe-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ merchantOrderId, orderId })
    });

    if (!res.ok) throw new Error('Verification failed');
    const { success, paymentStatus, total } = await res.json();

    if (success) {
      showSuccessPage(orderId, merchantOrderId, total);
    } else {
      window.location.href = 'order-failed.html';
    }
  } catch (err) {
    console.error('Verify error:', err);
    window.location.href = 'order-failed.html';
  }
}

function showSuccessPage(orderId, txnId, total) {
  if (typeof showSuccess === 'function') showSuccess({ orderId, txnId, total });
}

// ════════════════════════════════════════
// SHOW ERROR (no simulate buttons)
// ════════════════════════════════════════
function showPaymentError(message) {
  document.getElementById('phonepe-error-modal')?.remove();

  const el = document.createElement('div');
  el.id = 'phonepe-error-modal';
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.88);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;padding:1rem;animation:fadeIn .3s ease';
  el.innerHTML = `
    <div style="background:linear-gradient(135deg,#0f0f1a,#1a0f0f);border:1px solid rgba(252,92,125,.3);border-radius:24px;padding:2.5rem;max-width:440px;width:100%;text-align:center">
      <div style="font-size:3rem;margin-bottom:.75rem">⚠️</div>
      <h3 style="font-family:Syne,sans-serif;font-weight:800;font-size:1.4rem;margin-bottom:.5rem">Payment Error</h3>
      <p style="font-size:.85rem;color:#8888aa;margin-bottom:1.25rem">Could not connect to PhonePe. Please try again.</p>
      <div style="background:rgba(252,92,125,.08);border:1px solid rgba(252,92,125,.15);border-radius:12px;padding:.85rem;margin-bottom:1.5rem;font-family:'DM Mono',monospace;font-size:.75rem;color:#fc5c7d;text-align:left;word-break:break-all">
        ${message}
      </div>
      <div style="display:flex;gap:.875rem">
        <button onclick="document.getElementById('phonepe-error-modal').remove()" style="flex:1;padding:13px;border-radius:14px;background:linear-gradient(135deg,#7c5cfc,#fc5c7d);color:#fff;font-family:'DM Mono',monospace;font-size:.88rem;border:none;cursor:pointer;font-weight:600">
          Try Again
        </button>
        <a href="index.html" style="flex:1;padding:13px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#fff;font-family:'DM Mono',monospace;font-size:.88rem;cursor:pointer;display:flex;align-items:center;justify-content:center;text-decoration:none">
          Back to Shop
        </a>
      </div>
    </div>`;
  document.body.appendChild(el);
}

window.initiatePhonePePayment = initiatePhonePePayment;
window.verifyPayment = verifyPayment;
