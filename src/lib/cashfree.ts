import crypto from "crypto";

export type CashfreeEnv = "SANDBOX" | "PRODUCTION";

export interface CashfreeConfig {
  env: CashfreeEnv;
  appId: string;
  secretKey: string;
  apiBase: string;
  appUrl: string;
  configured: boolean;
}

const API_VERSION = "2023-08-01";

export function getCashfreeConfig(): CashfreeConfig {
  const env: CashfreeEnv =
    String(process.env.CASHFREE_ENV || "SANDBOX").toUpperCase() === "PRODUCTION"
      ? "PRODUCTION"
      : "SANDBOX";
  const appId = (process.env.CASHFREE_APP_ID || "").trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || "").trim();
  const apiBase =
    env === "PRODUCTION"
      ? "https://api.cashfree.com/pg"
      : "https://sandbox.cashfree.com/pg";
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");

  return {
    env,
    appId,
    secretKey,
    apiBase,
    appUrl,
    configured: Boolean(appId && secretKey),
  };
}

function buildHeaders(cfg: CashfreeConfig): HeadersInit {
  return {
    "Content-Type": "application/json",
    "x-api-version": API_VERSION,
    "x-client-id": cfg.appId,
    "x-client-secret": cfg.secretKey,
  };
}

export interface CreateCashfreeOrderParams {
  orderId: string;
  amount: number;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}

export interface CashfreeOrderResponse {
  cf_order_id: string;
  order_id: string;
  order_status: string;
  payment_session_id: string;
  order_amount: number;
  order_currency: string;
}

export async function createCashfreeOrder(
  params: CreateCashfreeOrderParams
): Promise<CashfreeOrderResponse> {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    throw new Error("Cashfree credentials (CASHFREE_APP_ID / CASHFREE_SECRET_KEY) are not configured.");
  }

  // Cashfree requires 10-digit Indian phone or E.164 without spaces
  const cleanPhone = params.customerPhone.replace(/[^0-9+]/g, "").slice(-10) || "9999999999";

  const payload = {
    order_id: params.orderId,
    order_amount: Number(params.amount.toFixed(2)),
    order_currency: "INR",
    customer_details: {
      customer_id: params.customerId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 45) || "cust_guest",
      customer_name: params.customerName || "Customer",
      customer_email: params.customerEmail || "customer@genze.store",
      customer_phone: cleanPhone,
    },
    order_meta: {
      return_url: `${cfg.appUrl}/order-confirmed/${encodeURIComponent(params.orderId)}?cf_check=1`,
      notify_url: `${cfg.appUrl}/api/webhooks/cashfree`,
    },
  };

  const res = await fetch(`${cfg.apiBase}/orders`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || `Cashfree order creation failed (${res.status})`);
  }

  return data as CashfreeOrderResponse;
}

export async function fetchCashfreeOrder(orderId: string): Promise<CashfreeOrderResponse> {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    throw new Error("Cashfree credentials are not configured.");
  }

  const res = await fetch(`${cfg.apiBase}/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
    headers: buildHeaders(cfg),
    cache: "no-store",
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || `Failed to fetch Cashfree order (${res.status})`);
  }

  return data as CashfreeOrderResponse;
}

export async function fetchCashfreePayments(orderId: string): Promise<Array<Record<string, unknown>>> {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) return [];

  const res = await fetch(`${cfg.apiBase}/orders/${encodeURIComponent(orderId)}/payments`, {
    method: "GET",
    headers: buildHeaders(cfg),
    cache: "no-store",
  });

  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function createCashfreeRefund(
  orderId: string,
  refundId: string,
  refundAmount: number,
  refundNote = "Merchant refund"
) {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    throw new Error("Cashfree credentials are not configured.");
  }

  const res = await fetch(`${cfg.apiBase}/orders/${encodeURIComponent(orderId)}/refunds`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify({
      refund_id: refundId,
      refund_amount: Number(refundAmount.toFixed(2)),
      refund_note: refundNote,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || `Cashfree refund failed (${res.status})`);
  }

  return data;
}

/**
 * Verifies Cashfree webhook HMAC-SHA256 signature:
 * expected = base64(HMAC_SHA256(secretKey, timestamp + rawBody))
 */
export function verifyCashfreeWebhookSignature(
  rawBody: string,
  timestamp: string | null,
  signature: string | null
): boolean {
  const cfg = getCashfreeConfig();
  if (!cfg.secretKey || !timestamp || !signature) return false;

  const expected = crypto
    .createHmac("sha256", cfg.secretKey)
    .update(timestamp + rawBody)
    .digest("base64");

  const bufA = Buffer.from(signature);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
