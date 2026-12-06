import {
  allCollections,
  allProducts as staticProducts,
  type Collection,
  type Product,
  type ProductVariant,
} from "@/lib/catalog";
import { isSupabaseConfigured } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

interface DbProductRow {
  id: number;
  handle: string;
  title: string;
  product_type: string | null;
  price: number;
  compare_at_price: number | null;
  available: boolean;
  status: string;
  inventory_qty: number;
  sku: string | null;
  collection_handle: string | null;
  image_url: string | null;
  alt_image_url: string | null;
  gallery_images: string[] | null;
  sizes: string[] | null;
  description: string | null;
  created_at: string;
}

interface DbVariantRow {
  id: number;
  product_id: number;
  sku: string | null;
  size: string;
  price: number;
  compare_at_price: number | null;
  stock_qty: number;
  available: boolean;
}

const staticByHandle = new Map(staticProducts.map((p) => [p.handle, p]));

function mapDbToProduct(row: DbProductRow, dbVariants: DbVariantRow[]): Product {
  const fallback = staticByHandle.get(row.handle);

  const sizes =
    dbVariants.length > 0
      ? dbVariants.map((v) => v.size)
      : Array.isArray(row.sizes) && row.sizes.length > 0
      ? row.sizes
      : ["S", "M", "L", "XL"];

  const variants: ProductVariant[] =
    dbVariants.length > 0
      ? dbVariants.map((v) => ({
          id: v.id,
          title: v.size,
          option1: v.size,
          option2: null,
          option3: null,
          sku: v.sku || row.sku || null,
          available: Boolean(row.available && v.available && v.stock_qty > 0),
          price: String(v.price ?? row.price),
          compare_at_price:
            v.compare_at_price != null
              ? String(v.compare_at_price)
              : row.compare_at_price != null
              ? String(row.compare_at_price)
              : null,
        }))
      : sizes.map((sz, idx) => ({
          id: row.id * 100 + idx + 1,
          title: sz,
          option1: sz,
          option2: null,
          option3: null,
          sku: row.sku ? `${row.sku}-${sz}` : null,
          available: Boolean(row.available && row.inventory_qty > 0),
          price: String(row.price),
          compare_at_price: row.compare_at_price != null ? String(row.compare_at_price) : null,
        }));

  const images: { id: number; src: string; alt?: string | null }[] = [];
  const addImg = (src: string | null | undefined) => {
    const clean = String(src || "").trim();
    if (!clean) return;
    if (!images.some((i) => i.src === clean)) {
      images.push({ id: row.id * 100 + images.length + 1, src: clean, alt: row.title });
    }
  };

  if (Array.isArray(row.gallery_images) && row.gallery_images.length > 0) {
    for (const url of row.gallery_images) addImg(url);
  }
  addImg(row.image_url);
  addImg(row.alt_image_url);
  // Enrich with extra gallery images from static catalog if available
  if (fallback?.images?.length) {
    for (const img of fallback.images) {
      if (!images.some((i) => i.src === img.src)) {
        images.push(img);
      }
    }
  }

  return {
    id: row.id,
    title: row.title,
    handle: row.handle,
    body_html: row.description || fallback?.body_html || "",
    published_at: row.created_at,
    created_at: row.created_at,
    vendor: fallback?.vendor || "GenZ-è",
    product_type: row.product_type || fallback?.product_type || "Streetwear",
    tags: fallback?.tags || (row.collection_handle ? [row.collection_handle] : []),
    variants,
    images,
    options: [{ name: "Size", position: 1, values: sizes }],
  };
}

export async function fetchLiveProducts(): Promise<Product[]> {
  if (!isSupabaseConfigured) return staticProducts;

  try {
    const [{ data: prodRows, error: prodErr }, { data: varRows }] = await Promise.all([
      supabaseAdmin
        .from("ydwc_products")
        .select("*")
        .eq("status", "ACTIVE")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false }),
      supabaseAdmin.from("ydwc_product_variants").select("*").order("id", { ascending: true }),
    ]);

    if (prodErr || !prodRows || prodRows.length === 0) {
      return staticProducts;
    }

    const variantsByProd = new Map<number, DbVariantRow[]>();
    for (const v of (varRows ?? []) as DbVariantRow[]) {
      const list = variantsByProd.get(v.product_id) ?? [];
      list.push(v);
      variantsByProd.set(v.product_id, list);
    }

    return (prodRows as DbProductRow[]).map((row) =>
      mapDbToProduct(row, variantsByProd.get(row.id) ?? [])
    );
  } catch {
    return staticProducts;
  }
}

export async function fetchLiveProductByHandle(handle: string): Promise<Product | undefined> {
  const products = await fetchLiveProducts();
  return products.find((p) => p.handle === handle);
}

export async function fetchLiveProductsByHandles(
  handles: string[],
  liveProducts?: Product[]
): Promise<Product[]> {
  const products = liveProducts ?? (await fetchLiveProducts());
  const map = new Map(products.map((p) => [p.handle, p]));
  const result: Product[] = [];
  for (const h of handles) {
    const p = map.get(h);
    if (p) result.push(p);
  }
  return result;
}

export async function fetchLiveCollectionByHandle(handle: string): Promise<{
  collection: Collection;
  products: Product[];
}> {
  const products = await fetchLiveProducts();

  if (handle === "all") {
    return {
      collection: {
        id: 0,
        title: "All Products",
        handle: "all",
        description: "Full live streetwear catalog synced from inventory.",
        products_count: products.length,
      },
      products,
    };
  }

  const found = allCollections.find((c) => c.handle === handle);
  const keywordsByHandle: Record<string, string[]> = {
    "racing-jacket-1": ["racing", "ferrari", "leather", "jacket"],
    "racing-jacket": ["racing", "jacket", "henley", "toji"],
    "cny-jacket": ["cny", "chinese", "mandarin", "suede", "tang"],
    "t-shirts": ["tee", "t-shirt", "tshirt", "henley", "ringer", "raglan"],
    "waffle": ["waffle"],
    "shirt": ["shirt", "gauze", "seersucker"],
    "hoodies": ["hoodie", "zipper", "sweatshirt"],
    "sweatshirt": ["pant", "trackpant", "toji", "sweatpant", "barrel", "lower"],
    "combo-offer": ["combo", "duo", "pack", "bundle"],
    "tees-henley": ["henley"],
    "ringer": ["ringer"],
  };

  const kws = keywordsByHandle[handle] ?? [handle.replace(/-/g, " ")];
  const matched = products.filter((p) => {
    if (p.tags.includes(handle)) return true;
    const hay = `${p.title} ${p.handle} ${p.product_type} ${p.tags.join(" ")}`.toLowerCase();
    return kws.some((kw) => hay.includes(kw));
  });

  return {
    collection: found ?? {
      id: 0,
      title: handle.replace(/-/g, " ").toUpperCase(),
      handle,
      description: "",
      products_count: matched.length,
    },
    products: matched.length > 0 ? matched : products.slice(0, 16),
  };
}
