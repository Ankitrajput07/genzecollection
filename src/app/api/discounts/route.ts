import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { logAdminAudit, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { data, error } = await supabaseAdmin
    .from("ydwc_discounts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ discounts: data ?? [] });
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const code = String(body.code ?? "").trim().toUpperCase().replace(/\s+/g, "");
    if (!code) return NextResponse.json({ error: "Discount code required" }, { status: 400 });

    const { data, error } = await supabaseAdmin
      .from("ydwc_discounts")
      .insert({
        code,
        type: body.type === "FIXED" ? "FIXED" : "PERCENT",
        value: Number(body.value) || 10,
        active: body.active !== false,
        min_order_value: Number(body.min_order_value) || 0,
        max_discount: body.max_discount ? Number(body.max_discount) : null,
        usage_limit: body.usage_limit ? Number(body.usage_limit) : null,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await logAdminAudit("DISCOUNT_CREATED", "discount", String(data.id), { code });
    return NextResponse.json({ discount: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const { id, active } = body;
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const { data, error } = await supabaseAdmin
      .from("ydwc_discounts")
      .update({ active: Boolean(active) })
      .eq("id", id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await logAdminAudit("DISCOUNT_UPDATED", "discount", String(id), { active: Boolean(active) });
    return NextResponse.json({ discount: data });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { error } = await supabaseAdmin.from("ydwc_discounts").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAdminAudit("DISCOUNT_DELETED", "discount", id);
  return NextResponse.json({ ok: true });
}
