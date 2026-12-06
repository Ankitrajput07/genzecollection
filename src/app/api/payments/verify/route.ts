import { NextResponse } from "next/server";
import { fetchCashfreeOrder, fetchCashfreePayments, getCashfreeConfig } from "@/lib/cashfree";
import { finalizePaidOrder, markPaymentFailed } from "@/lib/orderFinalizer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderNumber = String(body.orderNumber || "").trim();
    if (!orderNumber) {
      return NextResponse.json({ error: "orderNumber is required" }, { status: 400 });
    }

    const { data: order } = await supabaseAdmin
      .from("ydwc_orders")
      .select("*")
      .eq("order_number", orderNumber)
      .maybeSingle();

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.payment_method === "COD" || order.payment_status === "PAID") {
      return NextResponse.json({
        verified: true,
        payment_status: order.payment_status,
        order_status: order.status,
      });
    }

    const cfg = getCashfreeConfig();
    if (!cfg.configured) {
      return NextResponse.json({
        verified: false,
        payment_status: order.payment_status,
        message: "Cashfree credentials not configured.",
      });
    }

    const cfOrder = await fetchCashfreeOrder(orderNumber);
    const payments = await fetchCashfreePayments(orderNumber);
    const latestPayment = payments[0] as Record<string, unknown> | undefined;

    if (cfOrder.order_status === "PAID") {
      const paymentId = String(latestPayment?.cf_payment_id || "");
      const methodObj = latestPayment?.payment_group || "Cashfree Online";
      await finalizePaidOrder(orderNumber, {
        gatewayPaymentId: paymentId,
        paymentMethodDetail: String(methodObj),
        rawPayload: { cfOrder, latestPayment },
      });

      return NextResponse.json({
        verified: true,
        payment_status: "PAID",
        order_status: "PENDING",
      });
    }

    if (cfOrder.order_status === "EXPIRED" || cfOrder.order_status === "TERMINATED") {
      await markPaymentFailed(orderNumber, `Cashfree status: ${cfOrder.order_status}`, {
        cfOrder,
      });
      return NextResponse.json({
        verified: false,
        payment_status: "FAILED",
        order_status: "PAYMENT_PENDING",
      });
    }

    return NextResponse.json({
      verified: false,
      payment_status: "PENDING",
      cashfree_status: cfOrder.order_status,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payment verification failed" },
      { status: 500 }
    );
  }
}
