import { NextResponse } from "next/server";
import { checkShiprocketServiceability, getShiprocketConfig } from "@/lib/shiprocket";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pincode = (searchParams.get("pincode") || "").replace(/\D/g, "").trim();
  const cod = searchParams.get("cod") === "1";

  if (!/^\d{6}$/.test(pincode)) {
    return NextResponse.json(
      { serviceable: false, message: "Enter a valid 6-digit Indian pincode." },
      { status: 400 }
    );
  }

  const cfg = getShiprocketConfig();
  if (!cfg.configured) {
    return NextResponse.json({
      serviceable: true,
      codAvailable: true,
      estimatedDays: 4,
      bestCourier: "Standard Express",
      source: "estimate",
      message: "Delivery available in 3–5 business days.",
    });
  }

  try {
    const { data: settings } = await supabaseAdmin
      .from("ydwc_settings")
      .select("shiprocket_pickup_pincode")
      .eq("id", 1)
      .maybeSingle();

    const pickup = settings?.shiprocket_pickup_pincode || "395007";
    const result = await checkShiprocketServiceability(pickup, pincode, cod);

    return NextResponse.json({
      ...result,
      source: "shiprocket",
      message: result.serviceable
        ? `Estimated delivery in ${result.estimatedDays} days via ${result.bestCourier}.`
        : "Sorry, this pincode is currently not serviceable.",
    });
  } catch {
    return NextResponse.json({
      serviceable: true,
      codAvailable: true,
      estimatedDays: 4,
      source: "fallback",
      message: "Delivery available in 3–5 business days.",
    });
  }
}
