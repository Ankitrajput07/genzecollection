import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { logAdminAudit, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { data, error } = await supabaseAdmin
    .from("ydwc_returns")
    .select("*, ydwc_orders(order_number, customer_name, customer_phone, total)")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ returns: data ?? [] });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderNumber = String(body.orderNumber || "").trim().toUpperCase();
    const contact = String(body.contact || "").trim().toLowerCase();
    const type = body.type === "EXCHANGE" ? "EXCHANGE" : "RETURN";
    const reason = String(body.reason || "").trim();

    if (!orderNumber || !contact || !reason) {
      return NextResponse.json(
        { error: "Order number, contact, and reason are required." },
        { status: 400 }
      );
    }

    const { data: order } = await supabaseAdmin
      .from("ydwc_orders")
      .select("*")
      .ilike("order_number", orderNumber)
      .maybeSingle();

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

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
      return NextResponse.json({ error: "Contact does not match order." }, { status: 403 });
    }

    const { data: created, error } = await supabaseAdmin
      .from("ydwc_returns")
      .insert({
        order_id: order.id,
        type,
        reason,
        items: order.items ?? [],
        status: "REQUESTED",
        refund_amount: type === "RETURN" ? Number(order.total) || 0 : 0,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await supabaseAdmin.from("ydwc_events").insert({
      session_id: "server",
      visitor_id: order.customer_id || "server",
      event_name: "return_requested",
      path: "/track",
      order_number: order.order_number,
      properties: { type, reason },
    });

    return NextResponse.json({ ok: true, returnRequest: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid return request." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.status) patch.status = String(body.status);
    if (body.admin_notes !== undefined) patch.admin_notes = String(body.admin_notes);

    const { data, error } = await supabaseAdmin
      .from("ydwc_returns")
      .update(patch)
      .eq("id", id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await logAdminAudit("RETURN_UPDATED", "return", id, patch);
    return NextResponse.json({ returnRequest: data });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
