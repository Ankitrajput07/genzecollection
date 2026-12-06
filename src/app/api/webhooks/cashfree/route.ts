import { NextResponse } from "next/server";
import { verifyCashfreeWebhookSignature } from "@/lib/cashfree";
import { finalizePaidOrder, markPaymentFailed } from "@/lib/orderFinalizer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const timestamp = request.headers.get("x-webhook-timestamp");
    const signature = request.headers.get("x-webhook-signature");

    if (!verifyCashfreeWebhookSignature(rawBody, timestamp, signature)) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as {
      type?: string;
      data?: {
        order?: { order_id?: string };
        payment?: {
          cf_payment_id?: string | number;
          payment_status?: string;
          payment_group?: string;
          payment_message?: string;
        };
        refund?: {
          order_id?: string;
          cf_refund_id?: string;
          refund_amount?: number;
          refund_status?: string;
        };
      };
    };

    const eventType = payload.type || "";
    const orderNumber = payload.data?.order?.order_id || payload.data?.refund?.order_id || "";

    if (!orderNumber) {
      return NextResponse.json({ ok: true, ignored: "No order_id in payload" });
    }

    if (eventType === "PAYMENT_SUCCESS_WEBHOOK") {
      await finalizePaidOrder(orderNumber, {
        gatewayPaymentId: String(payload.data?.payment?.cf_payment_id || ""),
        paymentMethodDetail: String(payload.data?.payment?.payment_group || "Cashfree Online"),
        rawPayload: payload as Record<string, unknown>,
      });
    } else if (
      eventType === "PAYMENT_FAILED_WEBHOOK" ||
      eventType === "PAYMENT_USER_DROPPED_WEBHOOK"
    ) {
      await markPaymentFailed(
        orderNumber,
        payload.data?.payment?.payment_message || eventType,
        payload as Record<string, unknown>
      );
    } else if (eventType === "REFUND_STATUS_WEBHOOK" && payload.data?.refund) {
      const refund = payload.data.refund;
      if (refund.refund_status === "SUCCESS") {
        const { data: order } = await supabaseAdmin
          .from("ydwc_orders")
          .select("id")
          .eq("order_number", orderNumber)
          .maybeSingle();

        if (order) {
          await supabaseAdmin
            .from("ydwc_orders")
            .update({ payment_status: "REFUNDED", updated_at: new Date().toISOString() })
            .eq("id", order.id);

          await supabaseAdmin
            .from("ydwc_payments")
            .update({
              status: "REFUNDED",
              refund_id: String(refund.cf_refund_id || ""),
              refund_amount: Number(refund.refund_amount) || 0,
              raw_webhook: payload as Record<string, unknown>,
              updated_at: new Date().toISOString(),
            })
            .eq("order_id", order.id);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing error" }, { status: 400 });
  }
}
