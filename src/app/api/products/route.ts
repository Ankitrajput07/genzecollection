import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminAuthenticated, requireAdmin } from "@/lib/adminAuth";
import { logAdminAudit, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const isAdmin = await isAdminAuthenticated();
  let query = supabaseAdmin
    .from("ydwc_products")
    .select("*")
    .order("created_at", { ascending: false });

  if (!isAdmin) {
    query = query.eq("status", "ACTIVE");
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ products: data ?? [] });
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const title = String(body.title ?? "").trim();
    if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });

    const handle =
      String(body.handle ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") ||
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;

    const qty = Number.isFinite(Number(body.inventory_qty)) ? Number(body.inventory_qty) : 25;
    const sizes =
      Array.isArray(body.sizes) && body.sizes.length ? body.sizes : ["S", "M", "L", "XL"];
    const price = Number(body.price) || 0;
    const compareAt = body.compare_at_price ? Number(body.compare_at_price) : null;

    const galleryImages: string[] = Array.isArray(body.gallery_images)
      ? body.gallery_images.map((u: unknown) => String(u || "").trim()).filter(Boolean)
      : [String(body.image_url ?? "").trim(), String(body.alt_image_url ?? "").trim()].filter(Boolean);

    const row = {
      handle,
      title,
      product_type: String(body.product_type ?? "Streetwear").trim(),
      price,
      compare_at_price: compareAt,
      available: body.available !== undefined ? Boolean(body.available) : qty > 0,
      status: ["ACTIVE", "DRAFT", "ARCHIVED"].includes(body.status) ? body.status : "ACTIVE",
      inventory_qty: qty,
      sku: String(body.sku ?? "").trim(),
      collection_handle: String(body.collection_handle ?? "all").trim(),
      image_url: galleryImages[0] ?? String(body.image_url ?? "").trim(),
      alt_image_url: galleryImages[1] ?? String(body.alt_image_url ?? "").trim(),
      gallery_images: galleryImages,
      sizes,
      description: String(body.description ?? "").trim(),
    };

    const { data, error } = await supabaseAdmin
      .from("ydwc_products")
      .insert(row)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Sync variants table for per-size stock tracking
    const perSizeQty = Math.max(1, Math.floor(qty / Math.max(1, sizes.length)));
    await supabaseAdmin.from("ydwc_product_variants").upsert(
      sizes.map((sz: string) => ({
        product_id: data.id,
        sku: row.sku ? `${row.sku}-${sz}` : `${handle.slice(0, 12).toUpperCase()}-${sz}`,
        size: String(sz).trim(),
        price,
        compare_at_price: compareAt,
        stock_qty: perSizeQty,
        available: row.available && perSizeQty > 0,
      })),
      { onConflict: "product_id,size" }
    );

    await logAdminAudit("PRODUCT_CREATED", "product", String(data.id), { handle, title, price });
    revalidatePath("/", "layout");
    return NextResponse.json({ product: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const id = body.id;
    if (!id) return NextResponse.json({ error: "Product id is required" }, { status: 400 });

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const k of [
      "title",
      "product_type",
      "price",
      "compare_at_price",
      "available",
      "status",
      "inventory_qty",
      "sku",
      "collection_handle",
      "image_url",
      "alt_image_url",
      "gallery_images",
      "sizes",
      "description",
    ]) {
      if (body[k] !== undefined) patch[k] = body[k];
    }

    if (Array.isArray(body.gallery_images)) {
      const cleaned = body.gallery_images
        .map((u: unknown) => String(u || "").trim())
        .filter(Boolean);
      patch.gallery_images = cleaned;
      patch.image_url = cleaned[0] ?? "";
      patch.alt_image_url = cleaned[1] ?? "";
    }

    const { data, error } = await supabaseAdmin
      .from("ydwc_products")
      .update(patch)
      .eq("id", id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Keep variant pricing in sync if price updated
    if (body.price !== undefined || body.compare_at_price !== undefined) {
      await supabaseAdmin
        .from("ydwc_product_variants")
        .update({
          price: data.price,
          compare_at_price: data.compare_at_price,
          updated_at: new Date().toISOString(),
        })
        .eq("product_id", id);
    }

    await logAdminAudit("PRODUCT_UPDATED", "product", String(id), patch);
    revalidatePath("/", "layout");
    return NextResponse.json({ product: data });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { error } = await supabaseAdmin.from("ydwc_products").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAdminAudit("PRODUCT_DELETED", "product", id);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
