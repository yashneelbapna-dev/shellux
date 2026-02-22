// ══════════════════════════════════════════════════
// SHELLUX — PhonePe Edge Function
// OAuth v2 API — Sandbox/Test mode
// Token → https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token
// Pay   → https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/pay
// ══════════════════════════════════════════════════

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ── PhonePe OAuth v2 Test Credentials ──
const CLIENT_ID = Deno.env.get("PHONEPE_CLIENT_ID") ?? "M238RDYVGI2H3_2601202151";
const CLIENT_SECRET = Deno.env.get("PHONEPE_CLIENT_SECRET") ?? "YzAxMzJjOGItZmYyMS00NmE3LTgwZDAtMzJhNjA2M2E4YTk5";
const CLIENT_VERSION = Deno.env.get("PHONEPE_CLIENT_VERSION") ?? "1";

// ── Supabase ──
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "https://mjbwfxoaeusbxryulure.supabase.co";
const SUPABASE_SVC_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

// ── Site URL ──
const SITE_URL = Deno.env.get("SITE_URL") ?? "http://localhost:3000";

// ── PhonePe Sandbox Endpoints ──
const TOKEN_URL = "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token";
const PAY_URL = "https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/pay";
const STATUS_BASE = "https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/order";

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
};

// ══════════════════════════════════════════════════
// GET TOKEN — try multiple formats
// ══════════════════════════════════════════════════
async function getToken(): Promise<string> {
    // PhonePe sandbox OAuth v2 token request
    // Try JSON body format first (some PhonePe sandbox versions require this)
    const jsonBody = {
        clientId: CLIENT_ID,
        clientVersion: Number(CLIENT_VERSION),
        clientSecret: CLIENT_SECRET,
        grantType: "client_credentials",
    };

    // Also prepare form-encoded format
    const formBody = new URLSearchParams({
        client_id: CLIENT_ID,
        client_version: CLIENT_VERSION,
        client_secret: CLIENT_SECRET,
        grant_type: "client_credentials",
    });

    console.log("[PhonePe] Getting token from:", TOKEN_URL);
    console.log("[PhonePe] client_id:", CLIENT_ID, "version:", CLIENT_VERSION);

    // Try JSON format first
    let res = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(jsonBody),
    });
    let text = await res.text();
    console.log("[PhonePe] Token (JSON attempt):", res.status, text);

    // If JSON didn't work, try form-encoded
    if (!res.ok || text.includes("CLIENT_NOT_FOUND")) {
        res = await fetch(TOKEN_URL, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: formBody.toString(),
        });
        text = await res.text();
        console.log("[PhonePe] Token (Form attempt):", res.status, text);
    }

    if (!res.ok) throw new Error(`PhonePe token error (${res.status}): ${text}`);
    const data = JSON.parse(text);
    if (!data.access_token) throw new Error("No access_token: " + text);
    return data.access_token;
}

// ══════════════════════════════════════════════════
// CREATE PAYMENT
// ══════════════════════════════════════════════════
async function createPayment(params: {
    orderId: string;
    amount: number;
    mobile?: string;
}) {
    const token = await getToken();
    const merchantOrderId = `SX${Date.now()}`;
    const redirectUrl = `${SITE_URL}/order-success.html?orderId=${params.orderId}&merchantOrderId=${merchantOrderId}`;

    const body = {
        merchantOrderId,
        amount: params.amount,
        expireAfter: 1200,
        paymentFlow: {
            type: "PG_CHECKOUT",
            message: "Payment for SHELLUX order",
            merchantUrls: { redirectUrl },
        },
    };

    console.log("[PhonePe] Pay request to:", PAY_URL);
    console.log("[PhonePe] Body:", JSON.stringify(body));

    const res = await fetch(PAY_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `O-Bearer ${token}`,
        },
        body: JSON.stringify(body),
    });

    const text = await res.text();
    console.log("[PhonePe] Pay response:", res.status, text);

    if (!res.ok) throw new Error(`PhonePe pay error (${res.status}): ${text}`);

    const data = JSON.parse(text);
    const redirectUrlOut = data?.redirectUrl || data?.data?.redirectUrl;
    if (!redirectUrlOut) throw new Error("No redirectUrl in response: " + text);

    return { redirectUrl: redirectUrlOut, merchantOrderId };
}

// ══════════════════════════════════════════════════
// VERIFY PAYMENT
// ══════════════════════════════════════════════════
async function verifyPayment(merchantOrderId: string) {
    const token = await getToken();
    const res = await fetch(`${STATUS_BASE}/${merchantOrderId}/status`, {
        headers: {
            "Authorization": `O-Bearer ${token}`,
            "Content-Type": "application/json",
        },
    });
    const text = await res.text();
    console.log("[PhonePe] Status:", res.status, text);
    return JSON.parse(text);
}

// ══════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════
serve(async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

    const path = new URL(req.url).pathname.split("/").pop();

    if (path === "create-phonepe-order" && req.method === "POST") {
        try {
            const { orderId, amount, userId, mobile } = await req.json();
            if (!orderId || !amount) return new Response(JSON.stringify({ error: "orderId and amount required" }), { status: 400, headers: CORS });

            const { redirectUrl, merchantOrderId } = await createPayment({ orderId, amount: Number(amount), mobile });

            if (SUPABASE_SVC_KEY && !orderId.startsWith("TEMP_")) {
                createClient(SUPABASE_URL, SUPABASE_SVC_KEY)
                    .from("orders").update({ phonepe_merchant_order_id: merchantOrderId }).eq("id", orderId)
                    .then(() => { }).catch(() => { });
            }

            return new Response(JSON.stringify({ redirectUrl, merchantOrderId }), { headers: CORS });

        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            console.error("[PhonePe] Error:", msg);
            return new Response(JSON.stringify({ error: msg }), { status: 500, headers: CORS });
        }
    }

    if (path === "verify-phonepe-payment" && req.method === "POST") {
        try {
            const { merchantOrderId, orderId } = await req.json();
            const data = await verifyPayment(merchantOrderId);
            const isSuccess = data?.state === "COMPLETED";

            if (SUPABASE_SVC_KEY && orderId) {
                createClient(SUPABASE_URL, SUPABASE_SVC_KEY)
                    .from("orders").update({
                        payment_status: isSuccess ? "success" : "failed",
                        status: isSuccess ? "confirmed" : "payment_failed",
                        phonepe_transaction_id: merchantOrderId,
                    }).eq("id", orderId)
                    .then(() => { }).catch(() => { });
            }

            return new Response(JSON.stringify({ success: isSuccess, paymentStatus: data?.state, total: data?.amount || 0 }), { headers: CORS });
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            return new Response(JSON.stringify({ error: msg, success: false }), { status: 500, headers: CORS });
        }
    }

    return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers: CORS });
});
