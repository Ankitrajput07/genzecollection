import { NextResponse } from "next/server";
import { getShiprocketConfig } from "@/lib/shiprocket";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  try {
    const cfg = getShiprocketConfig();
    if (cfg.webhookToken) {
      const token = request.headers.get("x-api-key") || "";
      if (token !== cfg.webhookToken) {
        return NextResponse.json({ error: "Invalid webhook token" }, { status: 401 });
      }
    }

    const payload = await request.json();
    const orderNumber = String(payload.order_id || "").trim();
    const awb = String(payload.awb || "").trim();
    const currentStatus = String(payload.current_status || payload.shipment_status || "")
      .trim()
      .toUpperCase();
    const location = String(payload.current_location || payload.scans?.[0]?.location || "").trim();
    const description = String(
      payload.scans?.[0]?.activity || payload.current_status || "Shipment status updated"
    ).trim();

    if (!orderNumber && !awb) {
      return NextResponse.json({ ok: true, ignored: "No order_id or awb" });
    }

    let query = supabaseAdmin.from("ydwc_orders").select("*");
    if (orderNumber) {
      query = query.eq("order_number", orderNumber);
    } else {
      query = query.eq("awb_code", awb);
    }

    const { data: order } = await query.maybeSingle();
    if (!order) {
      return NextResponse.json({ ok: true, ignored: "Order not found" });
    }

    const nowIso = new Date().toISOString();
    const orderPatch: Record<string, unknown> = { updated_at: nowIso };
    if (awb && !order.awb_code) {
      orderPatch.awb_code = awb;
      orderPatch.tracking_number = awb;
    }

    if (currentStatus.includes("DELIVERED") && !currentStatus.includes("RTO") && !currentStatus.includes("UN")) {
      orderPatch.status = "DELIVERED";
      orderPatch.fulfillment_status = "FULFILLED";
      if (order.payment_method === "COD") {
        orderPatch.payment_status = "PAID";
      }
    } else if (currentStatus.includes("RTO")) {
      orderPatch.fulfillment_status = "RETURNED";
      if (currentStatus.includes("DELIVERED")) {
        orderPatch.status = "CANCELLED";
      }
    } else if (
      currentStatus.includes("TRANSIT") ||
      currentStatus.includes("PICKED") ||
      currentStatus.includes("OUT FOR DELIVERY") ||
      currentStatus.includes("DISPATCHED")
    ) {
      orderPatch.status = "DISPATCHED";
      orderPatch.fulfillment_status = "IN_TRANSIT";
    }

    await supabaseAdmin.from("ydwc_orders").update(orderPatch).eq("id", order.id);

    const { data: shipment } = await supabaseAdmin
      .from("ydwc_shipments")
      .select("id")
      .eq("order_id", order.id)
      .maybeSingle();

    if (shipment) {
      await supabaseAdmin
        .from("ydwc_shipments")
        .update({
          status: currentStatus || "IN_TRANSIT",
          awb_code: awb || undefined,
          last_event_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", shipment.id);
    }

    await supabaseAdmin.from("ydwc_shipment_events").insert({
      shipment_id: shipment?.id || null,
      order_id: order.id,
      status: currentStatus || "UPDATE",
      location,
      description,
      event_time: nowIso,
      raw_payload: payload,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid shipping webhook payload" }, { status: 400 });
  }
}
