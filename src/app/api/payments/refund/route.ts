import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { createCashfreeRefund, getCashfreeConfig } from "@/lib/cashfree";
import { logAdminAudit, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const orderId = String(body.orderId || "").trim();
    const reason = String(body.reason || "Merchant initiated refund").trim();

    if (!orderId) {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }

    const { data: order } = await supabaseAdmin
      .from("ydwc_orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.payment_method === "COD") {
      return NextResponse.json(
        { error: "COD orders cannot be refunded via Cashfree API. Process manual UPI/bank refund." },
        { status: 400 }
      );
    }

    if (order.payment_status === "REFUNDED") {
      return NextResponse.json({ error: "Order is already refunded." }, { status: 409 });
    }

    const cfg = getCashfreeConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        { error: "Cashfree credentials are not configured in .env.local." },
        { status: 503 }
      );
    }

    const refundAmount = body.amount
      ? Math.min(Number(order.total), Math.max(1, Number(body.amount)))
      : Number(order.total);
    const refundId = `REF-${order.order_number}-${Date.now().toString().slice(-4)}`;

    const cfRefund = await createCashfreeRefund(
      order.order_number,
      refundId,
      refundAmount,
      reason
    );

    const nowIso = new Date().toISOString();
    const { data: updatedOrder } = await supabaseAdmin
      .from("ydwc_orders")
      .update({
        payment_status: "REFUNDED",
        status: "CANCELLED",
        updated_at: nowIso,
      })
      .eq("id", order.id)
      .select()
      .single();

    await supabaseAdmin
      .from("ydwc_payments")
      .update({
        status: refundAmount < Number(order.total) ? "PARTIAL_REFUND" : "REFUNDED",
        refund_id: String(cfRefund?.cf_refund_id || refundId),
        refund_amount: refundAmount,
        updated_at: nowIso,
      })
      .eq("order_id", order.id);

    await logAdminAudit("REFUND_ISSUED", "order", order.id, {
      order_number: order.order_number,
      refundId,
      refundAmount,
      reason,
    });

    return NextResponse.json({ ok: true, order: updatedOrder, refund: cfRefund });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Refund failed" },
      { status: 502 }
    );
  }
}
