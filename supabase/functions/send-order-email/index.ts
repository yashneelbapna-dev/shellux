// ══════════════════════════════════════════════════════════════
// SHELLUX — Order Status Email Edge Function
// Sends emails via Gmail SMTP (denomailer)
// Triggered by Supabase Webhook on orders table INSERT/UPDATE
// ══════════════════════════════════════════════════════════════

// @ts-nocheck — Deno-only environment; ignore browser TS errors
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

// ── EMAIL TEMPLATES ──────────────────────────────────────────
const emailTemplates: Record<string, (order: any) => { subject: string; html: string }> = {

  ordered: (order) => ({
    subject: `✅ Order Placed — SHELLUX #${order.id.slice(0, 8).toUpperCase()}`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0b0b14;color:#fff;border-radius:20px;overflow:hidden;border:1px solid rgba(124,92,252,0.2)">
        <div style="background:linear-gradient(135deg,#7c5cfc,#fc5c7d);padding:40px 20px;text-align:center">
          <h1 style="margin:0;font-size:28px;letter-spacing:2px">SHELLUX</h1>
          <p style="margin:10px 0 0;opacity:0.9">Your order is placed! 🎉</p>
        </div>
        <div style="padding:40px 30px">
          <p>Hey ${order.customer_name || 'there'}!</p>
          <p>Thank you for your order. We've received it and will start processing it right away.</p>
          <div style="background:rgba(255,255,255,0.05);padding:20px;border-radius:12px;margin-top:30px">
            <div style="display:flex;justify-content:space-between;margin-bottom:20px">
              <div>
                <div style="font-size:12px;color:#8888aa;margin-bottom:4px;text-transform:uppercase">ORDER ID</div>
                <div style="font-weight:bold">#${order.id.slice(0, 8).toUpperCase()}</div>
              </div>
              <div style="text-align:right">
                <div style="font-size:12px;color:#8888aa;margin-bottom:4px;text-transform:uppercase">ORDER TOTAL</div>
                <div style="font-weight:bold">₹${order.total}</div>
              </div>
            </div>
            <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:20px">
              <div style="font-size:12px;color:#8888aa;margin-bottom:12px;text-transform:uppercase">ITEMS ORDERED</div>
              ${(order.items || []).map((item: any) => `
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:14px">
                  <span>${item.name} × ${item.qty || item.quantity}</span>
                  <span>₹${(item.price * (item.qty || item.quantity)).toLocaleString('en-IN')}</span>
                </div>`).join('')}
            </div>
          </div>
          <div style="margin-top:30px">
            <div style="font-size:12px;color:#8888aa;margin-bottom:8px;text-transform:uppercase">DELIVERY ADDRESS</div>
            <p style="font-size:14px;margin:0;line-height:1.6">
              ${order.address?.street || order.address?.line1 || ''}, ${order.address?.city || ''}, ${order.address?.state || ''} — ${order.address?.pincode || ''}
            </p>
          </div>
          <div style="margin-top:40px;text-align:center">
            <a href="${Deno.env.get('SITE_URL')}/order-tracking.html?id=${order.id}" style="background:#7c5cfc;color:#fff;padding:16px 32px;border-radius:100px;text-decoration:none;font-weight:bold;font-size:14px">Track Your Order</a>
          </div>
        </div>
        <div style="background:rgba(255,255,255,0.05);padding:20px;text-align:center;font-size:12px;color:#8888aa">
          <p>SHELLUX — Wear Your Phone. Own Your Style.</p>
          <p style="margin-bottom:0">You received this email because you placed an order on SHELLUX.</p>
        </div>
      </div>`
  }),

  confirmed: (order) => ({
    subject: `🔵 Order Confirmed — SHELLUX #${order.id.slice(0, 8).toUpperCase()}`,
    html: buildStatusEmail(order, 'confirmed', '🔵 Payment Confirmed!', 'Great news! Your payment has been verified and our team has confirmed your order. We are now preparing it for packing.', '#4285f4')
  }),

  packed: (order) => ({
    subject: `📦 Order Packed — SHELLUX #${order.id.slice(0, 8).toUpperCase()}`,
    html: buildStatusEmail(order, 'packed', '📦 Your Order is Packed!', 'Your items have been carefully packed and are ready to be handed over to our delivery partner. It will be shipped very soon!', '#f59e0b')
  }),

  shipped: (order) => ({
    subject: `🚚 Order Shipped — SHELLUX #${order.id.slice(0, 8).toUpperCase()}`,
    html: buildStatusEmail(order, 'shipped', '🚚 Your Order is On Its Way!', 'Your order has been shipped! Our delivery partner has picked it up and it is heading your way.', '#7c5cfc')
  }),

  out_for_delivery: (order) => ({
    subject: `🛵 Out for Delivery — SHELLUX #${order.id.slice(0, 8).toUpperCase()}`,
    html: buildStatusEmail(order, 'out_for_delivery', '🛵 Out for Delivery!', 'Exciting! Your order is out for delivery and will reach you today. Please keep your phone handy.', '#fc5c7d')
  }),

  delivered: (order) => ({
    subject: `✅ Order Delivered — SHELLUX #${order.id.slice(0, 8).toUpperCase()}`,
    html: buildStatusEmail(order, 'delivered', '✅ Delivered Successfully!', 'Your order has been delivered! We hope you love your new phone cover. Thank you for shopping with SHELLUX!', '#5cf0b8')
  }),

  cancelled: (order) => ({
    subject: `❌ Order Cancelled — SHELLUX #${order.id.slice(0, 8).toUpperCase()}`,
    html: buildStatusEmail(order, 'cancelled', '❌ Order Cancelled', 'We are sorry to inform you that your order has been cancelled. If this was a mistake or you have any questions, please contact our support team.', '#fc5c7d')
  }),
};

function buildStatusEmail(order: any, status: string, headline: string, message: string, accentColor: string): string {
  const steps = ['ordered', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'];
  const currentIndex = steps.indexOf(status);
  const stepLabels: Record<string, string> = {
    ordered: 'Ordered', confirmed: 'Confirmed', packed: 'Packed',
    shipped: 'Shipped', out_for_delivery: 'Out for Delivery', delivered: 'Delivered'
  };

  const progressBar = status === 'cancelled'
    ? `<div style="text-align:center;color:#fc5c7d;font-weight:bold;padding:10px">❌ Order Cancelled</div>`
    : steps.map((s, i) => `
        <div style="flex:1;text-align:center">
          <div style="width:24px;height:24px;border-radius:50%;background:${i <= currentIndex ? accentColor : 'rgba(255,255,255,0.1)'};color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:10px;margin-bottom:8px">
            ${i <= currentIndex ? '✓' : i + 1}
          </div>
          <div style="font-size:9px;color:${i <= currentIndex ? '#fff' : '#8888aa'}">${stepLabels[s]}</div>
        </div>`).join('');

  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0b0b14;color:#fff;border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.05)">
      <div style="background:rgba(255,255,255,0.03);padding:30px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.05)">
        <h2 style="margin:0;font-size:20px;letter-spacing:2px;color:#8888aa">SHELLUX</h2>
        <h1 style="margin:15px 0 0;font-size:24px;color:${accentColor}">${headline}</h1>
      </div>
      <div style="padding:40px 30px">
        <p style="margin:0;line-height:1.6;color:#ccc">${message}</p>
        <div style="margin:40px 0;background:rgba(255,255,255,0.02);padding:25px;border-radius:12px">
          <div style="font-size:12px;color:#8888aa;margin-bottom:20px;text-align:center;text-transform:uppercase;letter-spacing:1px">ORDER PROGRESS</div>
          <div style="display:flex;justify-content:space-between">${progressBar}</div>
        </div>
        <div style="display:flex;gap:20px;padding:20px;background:rgba(255,255,255,0.03);border-radius:12px;margin-top:30px">
          <div style="flex:1">
            <div style="font-size:11px;color:#8888aa;text-transform:uppercase">ORDER ID</div>
            <div style="font-weight:bold;margin-top:4px">#${order.id.slice(0, 8).toUpperCase()}</div>
          </div>
          <div style="flex:1">
            <div style="font-size:11px;color:#8888aa;text-transform:uppercase">TOTAL</div>
            <div style="font-weight:bold;margin-top:4px">₹${order.total}</div>
          </div>
        </div>
        <div style="margin-top:40px;text-align:center">
          <a href="${Deno.env.get('SITE_URL')}/order-tracking.html?id=${order.id}" style="border:1px solid ${accentColor};color:${accentColor};padding:14px 28px;border-radius:100px;text-decoration:none;font-weight:bold;font-size:13px">Track Your Order</a>
        </div>
      </div>
      <div style="background:rgba(255,255,255,0.02);padding:20px;text-align:center;font-size:11px;color:#8888aa">
        SHELLUX — Wear Your Phone. Own Your Style.
      </div>
    </div>`;
}

// ── MAIN HANDLER ─────────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*' } });

  try {
    const payload = await req.json();
    const { type, record: order, old_record } = payload;

    let statusToEmail: string | null = null;
    if (type === 'INSERT') {
      statusToEmail = 'ordered';
    } else if (type === 'UPDATE') {
      if (order.status !== old_record?.status) {
        statusToEmail = order.status;
      }
    }

    if (!statusToEmail || !emailTemplates[statusToEmail]) {
      return new Response(JSON.stringify({ skipped: true }), { status: 200 });
    }

    const toEmail = order.customer_email || order.user_email;
    if (!toEmail) {
      return new Response(JSON.stringify({ skipped: true, reason: 'no email' }), { status: 200 });
    }

    const templateFn = emailTemplates[statusToEmail];
    const { subject, html } = templateFn(order);

    // ── Send via Gmail SMTP ──
    const client = new SMTPClient({
      connection: {
        hostname: 'smtp.gmail.com',
        port: 465,
        tls: true,
        auth: {
          username: Deno.env.get('SMTP_USER')!,
          password: Deno.env.get('SMTP_PASSWORD')!,
        },
      },
    });

    await client.send({
      from: `SHELLUX Orders <${Deno.env.get('SMTP_USER')}>`,
      to: toEmail,
      subject: subject,
      html: html,
    });

    await client.close();

    // ── Log to Supabase ──
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    await supabase.from('order_status_logs').insert({
      order_id: order.id,
      status: statusToEmail,
      note: `Email sent to ${toEmail} via Gmail SMTP`,
      updated_by: type === 'INSERT' ? 'system' : 'admin'
    });

    return new Response(JSON.stringify({ success: true, sentTo: toEmail }), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err: any) {
    console.error('Email error:', err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
});
