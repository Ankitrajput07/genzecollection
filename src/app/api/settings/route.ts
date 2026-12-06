import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/adminAuth";
import { logAdminAudit, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("ydwc_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ settings: data });
}

export async function PUT(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const row = {
      id: 1,
      brand_name: String(body.brand_name ?? "GenZ-è").trim(),
      announcement: String(body.announcement ?? "").trim(),
      whatsapp: String(body.whatsapp ?? "919978656723").trim(),
      email: String(body.email ?? "genze.surat@gmail.com").trim(),
      cod_fee: Number(body.cod_fee) || 0,
      cashfree_enabled: Boolean(body.cashfree_enabled),
      cashfree_env: body.cashfree_env === "PRODUCTION" ? "PRODUCTION" : "SANDBOX",
      shiprocket_enabled: Boolean(body.shiprocket_enabled),
      shiprocket_pickup_pincode: String(body.shiprocket_pickup_pincode ?? "395007").trim(),
      cod_max_amount: Number(body.cod_max_amount) || 5000,
      gst_percent: Number(body.gst_percent) || 0,
      return_window_days: Number(body.return_window_days) || 7,
      razorpay_enabled: Boolean(body.razorpay_enabled),
      razorpay_key_id: String(body.razorpay_key_id ?? "").trim(),
      stripe_enabled: Boolean(body.stripe_enabled),
      stripe_publishable_key: String(body.stripe_publishable_key ?? "").trim(),
      upi_enabled: body.upi_enabled !== false,
      upi_id: String(body.upi_id ?? "ydwc@upi").trim(),
      cod_enabled: body.cod_enabled !== false,
      free_shipping_min: Number(body.free_shipping_min) || 0,
      ...(body.hero_stories !== undefined ? { hero_stories: body.hero_stories } : {}),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("ydwc_settings")
      .upsert(row)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await logAdminAudit("SETTINGS_UPDATED", "settings", "1");
    revalidatePath("/", "layout");
    return NextResponse.json({ settings: data });
  } catch {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const patch: Record<string, unknown> = {
      id: 1,
      updated_at: new Date().toISOString(),
    };

    if (Array.isArray(body.hero_stories)) {
      patch.hero_stories = body.hero_stories;
    }
    if (Array.isArray(body.shoppable_reels)) {
      patch.shoppable_reels = body.shoppable_reels;
    }

    if (patch.hero_stories === undefined && patch.shoppable_reels === undefined) {
      return NextResponse.json(
        { error: "hero_stories or shoppable_reels array is required" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("ydwc_settings")
      .upsert(patch)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await logAdminAudit("STORE_MEDIA_UPDATED", "settings", "1", {
      heroCount: Array.isArray(body.hero_stories) ? body.hero_stories.length : undefined,
      reelsCount: Array.isArray(body.shoppable_reels) ? body.shoppable_reels.length : undefined,
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ settings: data });
  } catch {
    return NextResponse.json({ error: "Invalid media payload" }, { status: 400 });
  }
}
