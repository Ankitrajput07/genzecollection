import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const code = String(body.code ?? "").trim().toUpperCase().replace(/\s+/g, "");
    const subtotal = Math.max(0, Number(body.subtotal) || 0);

    if (!code) {
      return NextResponse.json({ valid: false, message: "Enter a discount code." }, { status: 400 });
    }

    const { data: disc, error } = await supabaseAdmin
      .from("ydwc_discounts")
      .select("*")
      .eq("code", code)
      .maybeSingle();

    if (error || !disc || !disc.active) {
      return NextResponse.json(
        { valid: false, message: "Invalid or inactive coupon code." },
        { status: 404 }
      );
    }

    if (disc.expires_at && new Date(disc.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { valid: false, message: "This coupon has expired." },
        { status: 400 }
      );
    }

    if (disc.usage_limit && Number(disc.usage_count) >= Number(disc.usage_limit)) {
      return NextResponse.json(
        { valid: false, message: "This coupon has reached its usage limit." },
        { status: 400 }
      );
    }

    const minOrder = Number(disc.min_order_value) || 0;
    if (subtotal < minOrder) {
      return NextResponse.json(
        {
          valid: false,
          message: `Minimum order of ₹${minOrder} required for ${disc.code}.`,
        },
        { status: 400 }
      );
    }

    let discountAmount =
      disc.type === "FIXED"
        ? Math.min(subtotal, Number(disc.value) || 0)
        : Math.round((subtotal * (Number(disc.value) || 0)) / 100);

    if (disc.max_discount && discountAmount > Number(disc.max_discount)) {
      discountAmount = Number(disc.max_discount);
    }

    return NextResponse.json({
      valid: true,
      code: disc.code,
      type: disc.type,
      value: Number(disc.value),
      discountAmount,
      message:
        disc.type === "FIXED"
          ? `₹${discountAmount} off applied!`
          : `${disc.value}% off (₹${discountAmount} saved)!`,
    });
  } catch {
    return NextResponse.json({ valid: false, message: "Could not validate coupon." }, { status: 400 });
  }
}
