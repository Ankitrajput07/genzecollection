import { NextResponse } from "next/server";
import { isAdminAuthenticated, requireAdmin } from "@/lib/adminAuth";
import { logAdminAudit, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { data, error } = await supabaseAdmin
    .from("ydwc_orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ orders: data ?? [] });
}

interface IncomingOrderItem {
  productHandle?: string;
  handle?: string;
  title?: string;
  variantTitle?: string;
  size?: string;
  quantity?: number;
  price?: number;
}

export async function POST(request: Request) {
  try {
    const isAdmin = await isAdminAuthenticated();
    const body = await request.json();
    const rawItems: IncomingOrderItem[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
    }

    // Fetch live settings for COD fee & free shipping rules
    const { data: settings } = await supabaseAdmin
      .from("ydwc_settings")
      .select("cod_fee, free_shipping_min, cod_enabled, cod_max_amount")
      .eq("id", 1)
      .maybeSingle();

    // Recalculate prices from live DB products (never trust client-supplied prices for public checkout)
    const handles = rawItems
      .map((i) => String(i.productHandle || i.handle || "").trim())
      .filter(Boolean);

    const priceByHandle = new Map<string, { id: number; title: string; price: number }>();
    if (handles.length > 0) {
      const { data: dbProds } = await supabaseAdmin
        .from("ydwc_products")
        .select("id, handle, title, price")
        .in("handle", handles);
      for (const p of dbProds ?? []) {
        priceByHandle.set(p.handle, { id: p.id, title: p.title, price: Number(p.price) || 0 });
      }
    }

    const verifiedItems = rawItems.map((i) => {
      const handle = String(i.productHandle || i.handle || "").trim();
      const dbMatch = handle ? priceByHandle.get(handle) : undefined;
      const qty = Math.max(1, Math.min(20, Math.floor(Number(i.quantity) || 1)));
      const unitPrice = dbMatch ? dbMatch.price : isAdmin ? Math.max(0, Number(i.price) || 0) : 0;
      return {
        productId: dbMatch?.id ?? null,
        productHandle: handle,
        title: dbMatch?.title || String(i.title || "Item").trim(),
        variantTitle: String(i.variantTitle || i.size || "").trim(),
        quantity: qty,
        price: unitPrice,
      };
    });

    const subtotal = verifiedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    if (!isAdmin && subtotal <= 0) {
      return NextResponse.json(
        { error: "Unable to verify product prices for checkout" },
        { status: 400 }
      );
    }

    // Server-side discount verification
    let discountAmount = 0;
    const discountCode = String(body.discount_code || "").trim().toUpperCase();
    if (discountCode) {
      const { data: disc } = await supabaseAdmin
        .from("ydwc_discounts")
        .select("*")
        .eq("code", discountCode)
        .eq("active", true)
        .maybeSingle();
      if (disc) {
        const minOrder = Number(disc.min_order_value) || 0;
        if (subtotal >= minOrder) {
          discountAmount =
            disc.type === "FIXED"
              ? Math.min(subtotal, Number(disc.value) || 0)
              : Math.round((subtotal * (Number(disc.value) || 0)) / 100);
          if (disc.max_discount) {
            discountAmount = Math.min(discountAmount, Number(disc.max_discount));
          }
        }
      }
    }

    const paymentMethod = String(body.payment_method || "COD").toUpperCase();
    if (paymentMethod === "COD" && settings?.cod_enabled === false && !isAdmin) {
      return NextResponse.json({ error: "COD is currently disabled" }, { status: 400 });
    }

    const codFee = Number(settings?.cod_fee ?? 99);
    const shippingFee = paymentMethod === "COD" ? codFee : 0;
    const total = Math.max(0, subtotal - discountAmount + shippingFee);
    const orderNumber = `GENZ-E-${Date.now().toString().slice(-6)}`;

    // Public prepaid orders start as PENDING until Cashfree webhook/verify confirms payment
    const paymentStatus =
      isAdmin && paymentMethod === "PREPAID"
        ? "PAID"
        : paymentMethod === "COD"
        ? "PENDING"
        : "PENDING";

    const { data, error } = await supabaseAdmin
      .from("ydwc_orders")
      .insert({
        order_number: orderNumber,
        customer_name: String(body.customer_name || "Walk-in Customer").trim(),
        customer_phone: String(body.customer_phone || "").trim(),
        customer_email: String(body.customer_email || "").trim(),
        customer_city: String(body.customer_city || "").trim(),
        shipping_address: String(body.shipping_address || "").trim(),
        shipping_pincode: String(body.shipping_pincode || "").trim(),
        shipping_state: String(body.shipping_state || "").trim(),
        payment_method: paymentMethod,
        payment_gateway: paymentMethod === "COD" ? "COD" : "CASHFREE",
        payment_status: paymentStatus,
        fulfillment_status: "UNFULFILLED",
        items: verifiedItems,
        subtotal,
        discount_code: discountCode,
        discount_amount: discountAmount,
        shipping_fee: shippingFee,
        total,
        status: paymentMethod === "COD" ? "PENDING" : "PAYMENT_PENDING",
        notes: String(body.notes || "").trim(),
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ order: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid order payload" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const { id } = body;
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const k of [
      "status",
      "payment_status",
      "fulfillment_status",
      "tracking_number",
      "courier_name",
      "awb_code",
      "tracking_url",
      "notes",
    ]) {
      if (body[k] !== undefined) patch[k] = body[k];
    }

    const { data, error } = await supabaseAdmin
      .from("ydwc_orders")
      .update(patch)
      .eq("id", id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await logAdminAudit("ORDER_UPDATED", "order", String(id), patch);
    return NextResponse.json({ order: data });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
