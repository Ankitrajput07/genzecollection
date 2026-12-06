import { supabaseAdmin } from "@/lib/supabaseAdmin";

interface OrderItemRecord {
  productId?: number | null;
  productHandle?: string;
  title?: string;
  variantTitle?: string;
  quantity?: number;
  price?: number;
}

export async function finalizePaidOrder(
  orderNumber: string,
  details: {
    gatewayPaymentId?: string;
    paymentMethodDetail?: string;
    rawPayload?: Record<string, unknown>;
  } = {}
) {
  const { data: order, error } = await supabaseAdmin
    .from("ydwc_orders")
    .select("*")
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error || !order) {
    return { ok: false, reason: "Order not found" };
  }

  // Idempotency guard: if already marked PAID, do not deduct stock twice
  if (order.payment_status === "PAID") {
    return { ok: true, alreadyPaid: true, order };
  }

  const nowIso = new Date().toISOString();

  const { data: updatedOrder, error: updErr } = await supabaseAdmin
    .from("ydwc_orders")
    .update({
      payment_status: "PAID",
      status: order.status === "PAYMENT_PENDING" ? "PENDING" : order.status,
      gateway_payment_id: details.gatewayPaymentId || order.gateway_payment_id || "",
      updated_at: nowIso,
    })
    .eq("id", order.id)
    .select()
    .single();

  if (updErr) {
    return { ok: false, reason: updErr.message };
  }

  // Update payment record
  await supabaseAdmin
    .from("ydwc_payments")
    .update({
      status: "PAID",
      gateway_payment_id: details.gatewayPaymentId || null,
      payment_method_detail: details.paymentMethodDetail || "Cashfree Online",
      raw_webhook: details.rawPayload ?? null,
      updated_at: nowIso,
    })
    .eq("order_id", order.id);

  // Atomically decrement variant stock for every line item
  const items: OrderItemRecord[] = Array.isArray(order.items) ? order.items : [];
  for (const item of items) {
    if (item.productId && item.variantTitle) {
      await supabaseAdmin.rpc("ydwc_decrement_variant_stock", {
        p_product_id: item.productId,
        p_size: item.variantTitle,
        p_qty: Math.max(1, Number(item.quantity) || 1),
      });
    }
  }

  // Update customer lifetime stats
  if (order.customer_id) {
    const { data: cust } = await supabaseAdmin
      .from("ydwc_customers")
      .select("total_orders, total_spent")
      .eq("id", order.customer_id)
      .maybeSingle();
    if (cust) {
      await supabaseAdmin
        .from("ydwc_customers")
        .update({
          total_orders: (Number(cust.total_orders) || 0) + 1,
          total_spent: (Number(cust.total_spent) || 0) + (Number(order.total) || 0),
          updated_at: nowIso,
        })
        .eq("id", order.customer_id);
    }
  }

  // Log server-side revenue event for analytics
  await supabaseAdmin.from("ydwc_events").insert({
    session_id: "server",
    visitor_id: order.customer_id || "server",
    customer_id: order.customer_id || null,
    event_name: "order_completed",
    path: "/checkout",
    order_number: orderNumber,
    properties: {
      revenue: Number(order.total) || 0,
      subtotal: Number(order.subtotal) || 0,
      discount: Number(order.discount_amount) || 0,
      payment_method: order.payment_method,
      gateway: "CASHFREE",
      item_count: items.reduce((s, i) => s + (Number(i.quantity) || 1), 0),
    },
  });

  return { ok: true, alreadyPaid: false, order: updatedOrder };
}

export async function markPaymentFailed(
  orderNumber: string,
  reason: string,
  rawPayload?: Record<string, unknown>
) {
  const { data: order } = await supabaseAdmin
    .from("ydwc_orders")
    .select("id, payment_status")
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (!order || order.payment_status === "PAID") return;

  const nowIso = new Date().toISOString();
  await supabaseAdmin
    .from("ydwc_orders")
    .update({ payment_status: "FAILED", updated_at: nowIso })
    .eq("id", order.id);

  await supabaseAdmin
    .from("ydwc_payments")
    .update({
      status: "FAILED",
      payment_method_detail: reason.slice(0, 120),
      raw_webhook: rawPayload ?? null,
      updated_at: nowIso,
    })
    .eq("order_id", order.id);
}
