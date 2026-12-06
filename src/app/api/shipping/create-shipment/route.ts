import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import {
  createShiprocketShipment,
  getShiprocketConfig,
  type OrderForShipment,
} from "@/lib/shiprocket";
import { logAdminAudit, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const orderId = String(body.orderId || "").trim();
    if (!orderId) {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }

    const cfg = getShiprocketConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        {
          error:
            "Shiprocket API credentials (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD) are not set in .env.local.",
        },
        { status: 503 }
      );
    }

    const { data: order, error } = await supabaseAdmin
      .from("ydwc_orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.awb_code) {
      return NextResponse.json(
        { error: `Order already shipped with AWB ${order.awb_code}` },
        { status: 409 }
      );
    }

    const shipment = await createShiprocketShipment(order as OrderForShipment);
    const nowIso = new Date().toISOString();

    const { data: shipmentRow } = await supabaseAdmin
      .from("ydwc_shipments")
      .insert({
        order_id: order.id,
        provider: "SHIPROCKET",
        shiprocket_order_id: shipment.shiprocketOrderId,
        shiprocket_shipment_id: shipment.shiprocketShipmentId,
        awb_code: shipment.awbCode,
        courier_name: shipment.courierName,
        status: shipment.awbCode ? "AWB_ASSIGNED" : "CREATED",
        tracking_url: shipment.trackingUrl,
        label_url: shipment.labelUrl,
        last_event_at: nowIso,
      })
      .select()
      .single();

    await supabaseAdmin.from("ydwc_shipment_events").insert({
      shipment_id: shipmentRow?.id || null,
      order_id: order.id,
      status: shipment.awbCode ? "AWB_ASSIGNED" : "SHIPMENT_CREATED",
      location: "Kim, Surat Warehouse",
      description: shipment.awbCode
        ? `Packed & assigned to ${shipment.courierName} (AWB: ${shipment.awbCode})`
        : "Shipment created in Shiprocket; awaiting courier pickup.",
      event_time: nowIso,
    });

    const { data: updatedOrder } = await supabaseAdmin
      .from("ydwc_orders")
      .update({
        status: "DISPATCHED",
        fulfillment_status: "IN_TRANSIT",
        shiprocket_order_id: shipment.shiprocketOrderId,
        shiprocket_shipment_id: shipment.shiprocketShipmentId,
        awb_code: shipment.awbCode,
        courier_name: shipment.courierName,
        tracking_number: shipment.awbCode || shipment.shiprocketShipmentId,
        tracking_url: shipment.trackingUrl,
        label_url: shipment.labelUrl,
        updated_at: nowIso,
      })
      .eq("id", order.id)
      .select()
      .single();

    await logAdminAudit("SHIPMENT_CREATED", "order", order.id, {
      order_number: order.order_number,
      awb: shipment.awbCode,
      courier: shipment.courierName,
    });

    return NextResponse.json({ ok: true, order: updatedOrder, shipment });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create shipment" },
      { status: 502 }
    );
  }
}
