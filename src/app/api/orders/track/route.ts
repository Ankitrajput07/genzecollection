import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderNumber = String(body.orderNumber || "").trim().toUpperCase();
    const contact = String(body.contact || "").trim().toLowerCase();

    if (!orderNumber || !contact) {
      return NextResponse.json(
        { error: "Enter both your Order Number and Phone or Email." },
        { status: 400 }
      );
    }

    const { data: order } = await supabaseAdmin
      .from("ydwc_orders")
      .select("*")
      .ilike("order_number", orderNumber)
      .maybeSingle();

    if (!order) {
      return NextResponse.json({ error: "No order found with that number." }, { status: 404 });
    }

    // Verify customer identity via phone digits or email match
    const inputDigits = contact.replace(/\D/g, "");
    const orderDigits = String(order.customer_phone || "").replace(/\D/g, "");
    const phoneMatch =
      inputDigits.length >= 4 &&
      orderDigits.length >= 4 &&
      (orderDigits.endsWith(inputDigits) || inputDigits.endsWith(orderDigits.slice(-10)));
    const emailMatch =
      Boolean(order.customer_email) &&
      String(order.customer_email).trim().toLowerCase() === contact;

    if (!phoneMatch && !emailMatch) {
      return NextResponse.json(
        { error: "Phone number or email does not match this order." },
        { status: 403 }
      );
    }

    const [{ data: events }, { data: returns }] = await Promise.all([
      supabaseAdmin
        .from("ydwc_shipment_events")
        .select("id, status, location, description, event_time")
        .eq("order_id", order.id)
        .order("event_time", { ascending: false }),
      supabaseAdmin
        .from("ydwc_returns")
        .select("id, type, reason, status, refund_amount, created_at")
        .eq("order_id", order.id)
        .order("created_at", { ascending: false }),
    ]);

    return NextResponse.json({
      order: {
        order_number: order.order_number,
        customer_name: order.customer_name,
        customer_city: order.customer_city,
        shipping_state: order.shipping_state,
        shipping_pincode: order.shipping_pincode,
        payment_method: order.payment_method,
        payment_status: order.payment_status,
        fulfillment_status: order.fulfillment_status,
        status: order.status,
        courier_name: order.courier_name,
        awb_code: order.awb_code || order.tracking_number,
        tracking_url: order.tracking_url,
        items: order.items,
        subtotal: order.subtotal,
        discount_amount: order.discount_amount,
        shipping_fee: order.shipping_fee,
        total: order.total,
        created_at: order.created_at,
      },
      events: events ?? [],
      returns: returns ?? [],
    });
  } catch {
    return NextResponse.json({ error: "Could not look up order." }, { status: 400 });
  }
}
