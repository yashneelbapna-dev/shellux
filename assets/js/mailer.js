// ══════════════════════════════════════════════════════════════
// SHELLUX — mailer.js | Google Apps Script Email Relay
// Uses YOUR Gmail account directly. Zero third-party services.
// ══════════════════════════════════════════════════════════════
//
// ONE-TIME SETUP (3 minutes):
//
//  1. Open: https://script.google.com
//  2. Click  "+ New Project"
//  3. Delete everything and paste this code:
//
//     function doPost(e) {
//       try {
//         var d = JSON.parse(e.postData.contents);
//         GmailApp.sendEmail(d.to, d.subject, '', { htmlBody: d.html, name: 'SHELLUX Orders' });
//         return ContentService.createTextOutput(JSON.stringify({ok:true}))
//           .setMimeType(ContentService.MimeType.JSON);
//       } catch(err) {
//         return ContentService.createTextOutput(JSON.stringify({ok:false,error:err.message}))
//           .setMimeType(ContentService.MimeType.JSON);
//       }
//     }
//
//  4. Click  Deploy → New Deployment
//  5. Type:  Web App
//  6. "Execute as" → Me (yashneelbapna@gmail.com)
//  7. "Who has access" → Anyone
//  8. Click Deploy → Copy the Web App URL
//  9. Paste it into MAILER_URL below and save.
// ══════════════════════════════════════════════════════════════

const MAILER_URL = 'YOUR_GOOGLE_APPS_SCRIPT_URL'; // ← paste Web App URL here

// ── Core send function ───────────────────────────────────────
async function sendOrderEmail(toEmail, subject, html) {
    if (!MAILER_URL || MAILER_URL === 'YOUR_GOOGLE_APPS_SCRIPT_URL') {
        console.warn('[Mailer] MAILER_URL not set. Paste your Google Apps Script URL in mailer.js line 40.');
        return;
    }
    try {
        // mode: 'no-cors' is required for Google Apps Script — bypasses CORS preflight.
        // We don't read the response, we just fire and forget.
        await fetch(MAILER_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ to: toEmail, subject: subject, html: html })
        });
        console.log('[Mailer] Email dispatched to', toEmail);
    } catch (err) {
        console.error('[Mailer] Send failed:', err);
    }
}

// ── Email: Order Placed ──────────────────────────────────────
function emailOrderPlaced(opts) {
    var name = opts.name || 'Customer';
    var email = opts.email;
    var orderId = opts.orderId;
    var items = opts.items || [];
    var total = opts.total || 0;
    var address = opts.address || {};

    if (!email) return;

    var shortId = String(orderId).slice(0, 8).toUpperCase();
    var itemRows = items.map(function (i) {
        var qty = i.qty || i.quantity || 1;
        var price = (i.price * qty).toLocaleString('en-IN');
        return '<tr>'
            + '<td style="padding:6px 4px;border-bottom:1px solid rgba(255,255,255,0.05)">' + i.name + ' &times; ' + qty + '</td>'
            + '<td style="padding:6px 4px;border-bottom:1px solid rgba(255,255,255,0.05);text-align:right;font-weight:600">&#8377;' + price + '</td>'
            + '</tr>';
    }).join('');

    var html = ''
        + '<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;background:#0b0b14;color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid rgba(124,92,252,0.3)">'
        + '<div style="background:linear-gradient(135deg,#7c5cfc,#fc5c7d);padding:32px 24px;text-align:center">'
        + '<h1 style="margin:0;font-size:24px;letter-spacing:3px;font-weight:900">SHELLUX</h1>'
        + '<p style="margin:8px 0 0;font-size:15px;opacity:0.9">Order Confirmed! &#127881;</p>'
        + '</div>'
        + '<div style="padding:32px 24px">'
        + '<p style="margin:0 0 8px">Hey <strong>' + name + '</strong>!</p>'
        + '<p style="color:#aaaacc;margin:0 0 24px">We have received your order and will start processing it right away.</p>'
        + '<div style="background:rgba(255,255,255,0.06);padding:20px;border-radius:12px">'
        + '<div style="display:flex;justify-content:space-between;margin-bottom:16px">'
        + '<div>'
        + '<div style="font-size:10px;color:#8888aa;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">Order ID</div>'
        + '<div style="font-weight:700;font-size:15px">#' + shortId + '</div>'
        + '</div>'
        + '<div style="text-align:right">'
        + '<div style="font-size:10px;color:#8888aa;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">Total</div>'
        + '<div style="font-weight:700;font-size:15px;color:#7c5cfc">&#8377;' + total.toLocaleString('en-IN') + '</div>'
        + '</div>'
        + '</div>'
        + '<table style="width:100%;border-collapse:collapse;border-top:1px solid rgba(255,255,255,0.1);padding-top:12px">'
        + '<tr><td colspan="2" style="padding:10px 4px 6px;font-size:10px;color:#8888aa;text-transform:uppercase;letter-spacing:1px">Items Ordered</td></tr>'
        + itemRows
        + '<tr><td style="padding:12px 4px 0;font-weight:700">Total</td><td style="padding:12px 4px 0;text-align:right;font-weight:700;color:#7c5cfc">&#8377;' + total.toLocaleString('en-IN') + '</td></tr>'
        + '</table>'
        + '</div>'
        + '<div style="margin-top:20px;padding:16px;background:rgba(255,255,255,0.03);border-radius:10px;font-size:13px;color:#aaaacc">'
        + '<div style="font-size:10px;color:#8888aa;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Delivery Address</div>'
        + (address.name || '') + ', ' + (address.phone || '') + '<br>'
        + (address.street || '') + ', ' + (address.city || '') + ', ' + (address.state || '') + ' &mdash; ' + (address.pincode || '')
        + '</div>'
        + '<div style="margin-top:16px;padding:14px;background:rgba(252,185,92,0.08);border-radius:10px;border:1px solid rgba(252,185,92,0.2);font-size:13px;color:#fcb95c">'
        + '&#128179; <strong>Cash on Delivery</strong> &mdash; Please keep &#8377;' + total.toLocaleString('en-IN') + ' ready at delivery.'
        + '</div>'
        + '</div>'
        + '<div style="padding:16px;text-align:center;font-size:11px;color:#8888aa;border-top:1px solid rgba(255,255,255,0.05)">'
        + 'SHELLUX &mdash; Wear Your Phone. Own Your Style.'
        + '</div>'
        + '</div>';

    sendOrderEmail(email, 'Order Placed - SHELLUX #' + shortId, html);
}

// ── Email: Status Update ─────────────────────────────────────
function emailStatusUpdate(opts) {
    var name = opts.name || 'Customer';
    var email = opts.email;
    var orderId = opts.orderId;
    var newStatus = opts.newStatus;
    var total = opts.total || 0;

    if (!email) return;

    var configs = {
        confirmed: { label: 'Order Confirmed', color: '#4285f4', bg: 'rgba(66,133,244,0.12)', msg: 'Your payment is confirmed and our team has accepted your order. We are now preparing it for packing.' },
        packed: { label: 'Order Packed', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', msg: 'Your items have been carefully packed and will be handed over to our delivery partner very soon!' },
        shipped: { label: 'Order Shipped', color: '#7c5cfc', bg: 'rgba(124,92,252,0.12)', msg: 'Your order has been shipped! Our delivery partner has picked it up and it is on its way to you.' },
        out_for_delivery: { label: 'Out for Delivery', color: '#fc5c7d', bg: 'rgba(252,92,125,0.12)', msg: 'Your order is out for delivery today! Please keep your phone handy, it will arrive soon.' },
        delivered: { label: 'Order Delivered', color: '#5cf0b8', bg: 'rgba(92,240,184,0.12)', msg: 'Your order has been delivered successfully! We hope you love your new phone cover. Thank you for shopping with SHELLUX!' },
        cancelled: { label: 'Order Cancelled', color: '#fc5c7d', bg: 'rgba(252,92,125,0.08)', msg: 'Your order has been cancelled. If this was a mistake or you have any questions, please contact us.' }
    };

    var cfg = configs[newStatus];
    if (!cfg) return;

    var steps = ['ordered', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'];
    var stepLabels = { ordered: 'Ordered', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', out_for_delivery: 'On Way', delivered: 'Delivered' };
    var curIdx = steps.indexOf(newStatus);
    var shortId = String(orderId).slice(0, 8).toUpperCase();

    var progressCells = '';
    if (newStatus !== 'cancelled') {
        progressCells = steps.map(function (s, i) {
            var done = i <= curIdx;
            var bg = done ? cfg.color : '#1a1a2e';
            var fc = done ? '#ffffff' : '#555577';
            var lc = done ? '#ffffff' : '#555577';
            var mark = done ? '&#10003;' : (i + 1);
            return '<td style="text-align:center;padding:4px 2px">'
                + '<div style="width:24px;height:24px;border-radius:50%;background:' + bg + ';color:' + fc + ';font-size:11px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:5px">' + mark + '</div>'
                + '<div style="font-size:9px;color:' + lc + '">' + (stepLabels[s] || s) + '</div>'
                + '</td>';
        }).join('');
    }

    var progressSection = newStatus === 'cancelled'
        ? '<div style="text-align:center;padding:16px;color:#fc5c7d;font-weight:700;font-size:15px">&#10060; Order Cancelled</div>'
        : '<table style="width:100%;border-collapse:collapse"><tr>' + progressCells + '</tr></table>';

    var html = ''
        + '<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;background:#0b0b14;color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,0.06)">'
        + '<div style="background:' + cfg.bg + ';padding:28px 24px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.06)">'
        + '<p style="margin:0 0 8px;font-size:12px;letter-spacing:3px;color:#8888aa">SHELLUX</p>'
        + '<h1 style="margin:0;font-size:22px;color:' + cfg.color + '">' + cfg.label + '</h1>'
        + '</div>'
        + '<div style="padding:28px 24px">'
        + '<p>Hey <strong>' + name + '</strong>,</p>'
        + '<p style="color:#aaaacc;margin:0 0 24px">' + cfg.msg + '</p>'
        + '<div style="background:rgba(255,255,255,0.03);padding:18px;border-radius:12px;margin-bottom:20px">'
        + '<div style="font-size:10px;color:#8888aa;text-transform:uppercase;letter-spacing:1px;text-align:center;margin-bottom:16px">Order Progress</div>'
        + progressSection
        + '</div>'
        + '<div style="display:flex;gap:12px;padding:14px;background:rgba(255,255,255,0.03);border-radius:10px">'
        + '<div><div style="font-size:10px;color:#8888aa;text-transform:uppercase;letter-spacing:1px">Order</div><div style="font-weight:700;margin-top:4px">#' + shortId + '</div></div>'
        + '<div style="margin-left:auto;text-align:right"><div style="font-size:10px;color:#8888aa;text-transform:uppercase;letter-spacing:1px">Total</div><div style="font-weight:700;color:' + cfg.color + ';margin-top:4px">&#8377;' + total.toLocaleString('en-IN') + '</div></div>'
        + '</div>'
        + '</div>'
        + '<div style="padding:16px;text-align:center;font-size:11px;color:#8888aa;border-top:1px solid rgba(255,255,255,0.05)">'
        + 'SHELLUX &mdash; Wear Your Phone. Own Your Style.'
        + '</div>'
        + '</div>';

    sendOrderEmail(email, cfg.label + ' - SHELLUX #' + shortId, html);
}

// ── Global export ────────────────────────────────────────────
window.ShelluxMailer = {
    emailOrderPlaced: emailOrderPlaced,
    emailStatusUpdate: emailStatusUpdate
};
