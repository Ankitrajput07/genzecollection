const SHIPROCKET_BASE = "https://apiv2.shiprocket.in/v1/external";

let cachedToken = "";
let cachedTokenExpiresAt = 0;

export function getShiprocketConfig() {
  const email = (process.env.SHIPROCKET_EMAIL || "").trim();
  const password = (process.env.SHIPROCKET_PASSWORD || "").trim();
  const webhookToken = (process.env.SHIPROCKET_WEBHOOK_TOKEN || "").trim();
  return {
    email,
    password,
    webhookToken,
    configured: Boolean(email && password),
  };
}

export async function getShiprocketToken(forceRefresh = false): Promise<string> {
  const cfg = getShiprocketConfig();
  if (!cfg.configured) {
    throw new Error("Shiprocket credentials (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD) are not configured.");
  }

  if (!forceRefresh && cachedToken && Date.now() < cachedTokenExpiresAt) {
    return cachedToken;
  }

  const res = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: cfg.email, password: cfg.password }),
  });

  const data = await res.json();
  if (!res.ok || !data?.token) {
    throw new Error(data?.message || `Shiprocket auth failed (${res.status})`);
  }

  cachedToken = String(data.token);
  cachedTokenExpiresAt = Date.now() + 8 * 60 * 60 * 1000; // 8 hours
  return cachedToken;
}

async function srFetch(path: string, init: RequestInit = {}) {
  const token = await getShiprocketToken();
  const res = await fetch(`${SHIPROCKET_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
    cache: "no-store",
  });

  if (res.status === 401) {
    const freshToken = await getShiprocketToken(true);
    return fetch(`${SHIPROCKET_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${freshToken}`,
        ...(init.headers || {}),
      },
      cache: "no-store",
    });
  }

  return res;
}

export async function checkShiprocketServiceability(
  pickupPincode: string,
  deliveryPincode: string,
  cod: boolean,
  weightKg = 0.5
) {
  const qs = new URLSearchParams({
    pickup_postcode: pickupPincode,
    delivery_postcode: deliveryPincode,
    cod: cod ? "1" : "0",
    weight: String(weightKg),
  });

  const res = await srFetch(`/courier/serviceability/?${qs.toString()}`, { method: "GET" });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || "Serviceability check failed");
  }

  const companies = (data?.data?.available_courier_companies ?? []) as Array<{
    courier_name?: string;
    estimated_delivery_days?: string | number;
    etd?: string;
    rate?: number;
    cod?: number;
  }>;

  if (companies.length === 0) {
    return {
      serviceable: false,
      codAvailable: false,
      estimatedDays: null,
      etd: null,
      bestCourier: null,
      shippingRate: null,
    };
  }

  const sorted = [...companies].sort((a, b) => (Number(a.rate) || 999) - (Number(b.rate) || 999));
  const best = sorted[0];

  return {
    serviceable: true,
    codAvailable: companies.some((c) => Number(c.cod) === 1),
    estimatedDays: Number(best.estimated_delivery_days) || 4,
    etd: best.etd || null,
    bestCourier: best.courier_name || "Standard Courier",
    shippingRate: Number(best.rate) || 0,
  };
}

export interface OrderForShipment {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_city: string;
  shipping_address: string;
  shipping_state: string;
  shipping_pincode: string;
  payment_method: string;
  subtotal: number;
  total: number;
  created_at: string;
  items: Array<{
    productHandle?: string;
    title: string;
    variantTitle?: string;
    quantity: number;
    price: number;
  }>;
}

export async function createShiprocketShipment(
  order: OrderForShipment,
  pickupLocation = "Primary"
) {
  const nameParts = (order.customer_name || "Customer").trim().split(/\s+/);
  const firstName = nameParts[0] || "Customer";
  const lastName = nameParts.slice(1).join(" ") || ".";
  const cleanPhone = (order.customer_phone || "").replace(/\D/g, "").slice(-10) || "9999999999";

  const orderPayload = {
    order_id: order.order_number,
    order_date: new Date(order.created_at).toISOString().slice(0, 16).replace("T", " "),
    pickup_location: pickupLocation,
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: order.shipping_address || order.customer_city || "Address",
    billing_city: order.customer_city || "Mumbai",
    billing_pincode: order.shipping_pincode || "400001",
    billing_state: order.shipping_state || "Maharashtra",
    billing_country: "India",
    billing_email: order.customer_email || "customer@genze.store",
    billing_phone: cleanPhone,
    shipping_is_billing: true,
    order_items: (order.items ?? []).map((item, idx) => ({
      name: `${item.title}${item.variantTitle ? ` (${item.variantTitle})` : ""}`.slice(0, 100),
      sku: `${(item.productHandle || "ITEM").slice(0, 18)}-${item.variantTitle || idx + 1}`,
      units: Math.max(1, Number(item.quantity) || 1),
      selling_price: Number(item.price) || 0,
    })),
    payment_method: order.payment_method === "COD" ? "COD" : "Prepaid",
    sub_total: Number(order.total) || Number(order.subtotal) || 0,
    length: 30,
    breadth: 24,
    height: 6,
    weight: Math.max(0.4, (order.items?.length || 1) * 0.35),
  };

  const createRes = await srFetch("/orders/create/adhoc", {
    method: "POST",
    body: JSON.stringify(orderPayload),
  });
  const createData = await createRes.json();

  if (!createRes.ok || !createData?.shipment_id) {
    throw new Error(createData?.message || "Shiprocket order creation failed");
  }

  const shiprocketOrderId = String(createData.order_id || "");
  const shiprocketShipmentId = String(createData.shipment_id);

  // Assign AWB automatically
  let awbCode = "";
  let courierName = "";
  try {
    const awbRes = await srFetch("/courier/assign/awb", {
      method: "POST",
      body: JSON.stringify({ shipment_id: shiprocketShipmentId }),
    });
    const awbData = await awbRes.json();
    awbCode = String(awbData?.response?.data?.awb_code || awbData?.awb_code || "");
    courierName = String(awbData?.response?.data?.courier_name || awbData?.courier_name || "");
  } catch {
    // AWB can be assigned manually in Shiprocket if wallet balance is low
  }

  // Generate printable shipping label PDF
  let labelUrl = "";
  try {
    const labelRes = await srFetch("/courier/generate/label", {
      method: "POST",
      body: JSON.stringify({ shipment_id: [Number(shiprocketShipmentId)] }),
    });
    const labelData = await labelRes.json();
    labelUrl = String(labelData?.label_url || "");
  } catch {
    // Label optional if AWB pending
  }

  const trackingUrl = awbCode
    ? `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`
    : `https://shiprocket.co/tracking/order/${encodeURIComponent(order.order_number)}`;

  return {
    shiprocketOrderId,
    shiprocketShipmentId,
    awbCode,
    courierName,
    labelUrl,
    trackingUrl,
  };
}
