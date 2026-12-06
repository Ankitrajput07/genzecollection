import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `******${digits.slice(-4)}`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const clean = decodeURIComponent(orderNumber || "").trim();
  if (!clean) {
    return NextResponse.json({ error: "Missing order number" }, { status: 400 });
  }

  const { data: order, error } = await supabaseAdmin
    .from("ydwc_orders")
    .select(
      "order_number, customer_name, customer_phone, customer_city, shipping_state, shipping_pincode, payment_method, payment_status, fulfillment_status, status, items, subtotal, discount_code, discount_amount, tax_amount, shipping_fee, total, courier_name, awb_code, tracking_url, created_at"
    )
    .eq("order_number", clean)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json({
    order: {
      ...order,
      customer_phone_masked: maskPhone(order.customer_phone || ""),
      customer_phone: undefined,
    },
  });
}
