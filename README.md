# SHELLUX — Premium Mobile Phone Covers 🛡️

> **Wear Your Phone. Own Your Style.**

Production-ready ecommerce website for SHELLUX — luxury iPhone & Samsung phone covers. Built with pure HTML5, CSS3, Vanilla JavaScript + Supabase + PhonePe PG.

---

## 🚀 Tech Stack

| Layer | Tech |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Database + Auth | Supabase (PostgreSQL + GoTrue) |
| Payment | PhonePe Payment Gateway (Sandbox ready) |
| OAuth | Supabase Auth + Google OAuth 2.0 |
| Hosting | GitHub Pages |
| Backend | Supabase Deno Edge Functions |

---

## 📁 File Structure

```
shellux-store/
├── index.html                          # Main storefront
├── admin.html                          # Admin dashboard
├── checkout.html                       # Checkout + address form
├── order-success.html                  # Payment confirmation + confetti
├── order-failed.html                   # Payment failure + retry
├── assets/
│   ├── css/
│   │   ├── main.css                    # Storefront styles
│   │   └── admin.css                   # Admin styles
│   ├── js/
│   │   ├── app.js                      # Supabase + Google Auth + products + cart
│   │   ├── admin.js                    # Admin dashboard logic
│   │   └── phonepe.js                  # PhonePe payment + verification
│   └── images/logo.svg
├── supabase/
│   ├── schema.sql                      # Tables + RLS + seed data
│   └── functions/
│       └── create-phonepe-order/
│           └── index.ts                # Deno Edge Function (SHA256 + verify)
├── .github/workflows/deploy.yml        # Auto-deploy to GitHub Pages
├── .env.example
└── README.md
```

---

## ⚡ Quick Start (Site works instantly — no setup required)

Just open `index.html` in the browser (or at `http://localhost:3000`).

- ✅ 12 mock products loaded automatically
- ✅ Cart, wishlist, product modals, animations all work
- ✅ PhonePe shows demo/sandbox simulation
- ✅ Google login shows demo mode

---

## 🔧 Full Setup Guide

### 1. Supabase Setup

1. Create a free project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** → paste contents of `supabase/schema.sql` → Run
3. Go to **Settings → API** → copy your **Project URL** and **anon key**
4. Open `assets/js/app.js` and replace:
   ```javascript
   const SUPABASE_URL = 'https://your-project.supabase.co';
   const SUPABASE_ANON_KEY = 'your_anon_key_here';
   ```
5. Do the same in `assets/js/admin.js`

### 2. Google OAuth

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a project → APIs & Services → OAuth 2.0 Credentials → Web Application
3. Set **Authorized redirect URI**:
   ```
   https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
   ```
4. Copy Client ID and Client Secret
5. Go to **Supabase Dashboard → Authentication → Providers → Google**
6. Enable Google, paste Client ID + Client Secret
7. Set **Site URL** in Supabase Auth settings:
   ```
   https://YOUR_USERNAME.github.io/shellux-store
   ```

> ✅ After this, the "Continue with Google" button will work with real accounts.
> `yashneelbapna@gmail.com` is auto-set as admin on first login.

### 3. PhonePe Integration

**Sandbox (already pre-configured — test immediately after connecting Supabase):**
- The sandbox credentials in `.env.example` work out of the box
- No PhonePe account needed for testing

**For Production:**
1. Register at [business.phonepe.com](https://business.phonepe.com)
2. Get your real Merchant ID and Salt Key
3. Deploy the Edge Function:
   ```bash
   npm install -g supabase
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   
   # Set secrets
   supabase secrets set PHONEPE_MERCHANT_ID=YOUR_REAL_ID
   supabase secrets set PHONEPE_SALT_KEY=YOUR_REAL_SALT_KEY
   supabase secrets set PHONEPE_SALT_INDEX=1
   supabase secrets set SITE_URL=https://YOUR_USERNAME.github.io/shellux-store
   
   # Deploy
   supabase functions deploy create-phonepe-order
   ```
4. Update `phonepe.js`:
   ```javascript
   const EDGE_FN_URL = 'https://YOUR_PROJECT.supabase.co/functions/v1';
   const USE_SANDBOX = false; // production
   ```

### 4. Admin Access

After connecting Supabase, the admin email `yashneelbapna@gmail.com` is automatically given admin role on first login.

Access the admin dashboard at `/admin.html`.

To manually set admin role:
```sql
UPDATE profiles SET role = 'admin' WHERE email = 'yashneelbapna@gmail.com';
```

### 5. Deploy to GitHub Pages

```bash
# Create repo
git init
git add .
git commit -m "init: SHELLUX storefront"
git remote add origin https://github.com/YOUR_USERNAME/shellux-store
git push -u origin main
```

Then: **GitHub repo → Settings → Pages → Source: gh-pages branch**

GitHub Actions auto-deploys on every push to `main`. Your site will be live at:
`https://YOUR_USERNAME.github.io/shellux-store`

---

## 📧 Email Notifications Setup (Resend)

### 1. Resend (Email Service)
1. Sign up at [resend.com](https://resend.com) (Free: 3000 emails/month)
2. Create an **API Key**
3. For testing: Use `onboarding@resend.dev` as your `FROM_EMAIL`
4. For production: Verify your domain (e.g. `orders@shellux.store`)

### 2. Deploy Edge Function
1. Update `supabase/functions/send-order-email/index.ts` with your details if needed
2. Deploy the function:
   ```bash
   supabase functions deploy send-order-email
   ```
3. Set secrets in Supabase Dashboard (or via CLI):
   ```bash
   supabase secrets set RESEND_API_KEY=re_xxxxxx
   supabase secrets set FROM_EMAIL=onboarding@resend.dev
   supabase secrets set SITE_URL=https://your-site.com
   ```

### 3. Database Webhook (Trigger)
1. Go to **Supabase Dashboard → Database → Webhooks**
2. Create Webhook: `order_status_email_trigger`
3. Table: `orders`
4. Events: **INSERT** (for 'ordered' email) + **UPDATE** (for all other status changes)
5. Type: **HTTP Request (POST)**
6. URL: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-order-email`
7. Headers:
   - `Authorization`: `Bearer YOUR_SERVICE_ROLE_KEY`
   - `Content-Type`: `application/json`

---

## 💳 Payment Flow

```
User clicks "Pay" on checkout.html
  → frontend calls Supabase Edge Function
  → Edge Function creates SHA256 checksum (SALT KEY STAYS SERVER-SIDE)
  → Edge Function calls PhonePe API
  → User redirected to PhonePe payment page
  → On payment: redirected to order-success.html
  → order-success.html verifies transaction
  → On success: confetti + order saved to DB
  → On failure: redirect to order-failed.html
```

---

## 🛡️ Security

| Security Measure | Implementation |
|---|---|
| PhonePe Salt Key | Never in frontend — Edge Function only |
| RLS Policies | Users can only see their own cart/orders |
| Admin Role Guard | Supabase row-level role check in admin.js |
| Google OAuth | Supabase handles token management |
| Cart Sync | Encrypted session storage + Supabase |

---

## 🎨 Design System

| Token | Value |
|---|---|
| Background | `#0a0a0f` |
| Neon Violet | `#7c5cfc` |
| Electric Rose | `#fc5c7d` |
| Teal | `#5cf0b8` |
| Heading Font | Syne 800 |
| Body Font | DM Mono |
| Glassmorphism | `backdrop-filter: blur(20px)` |

---

## 📱 Supported Devices

**iPhone:** 11, 12, 13, 14, 15, 15 Pro, 15 Pro Max, 16, 16 Pro, 16 Pro Max

**Samsung:** Galaxy S21–S24 Ultra, A14/A34/A54, Fold 5, Flip 5

---

Made with ❤️ in India 🇮🇳 | © 2025 SHELLUX
