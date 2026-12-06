import productsRaw from "@/data/products.json";
import collectionsRaw from "@/data/collections.json";
import homeContentRaw from "@/data/home-content.json";
import { siteConfig } from "./siteConfig";

export interface ProductVariant {
  id: number;
  title: string;
  option1: string | null;
  option2: string | null;
  option3: string | null;
  sku: string | null;
  available: boolean;
  price: string;
  compare_at_price: string | null;
}

export interface ProductImage {
  id: number;
  src: string;
  width?: number;
  height?: number;
  alt?: string | null;
}

export interface ProductOption {
  name: string;
  position: number;
  values: string[];
}

export interface Product {
  id: number;
  title: string;
  handle: string;
  body_html: string;
  published_at: string;
  created_at: string;
  vendor: string;
  product_type: string;
  tags: string[];
  variants: ProductVariant[];
  images: ProductImage[];
  options: ProductOption[];
}

export interface Collection {
  id: number;
  title: string;
  handle: string;
  description: string;
  products_count: number;
  image?: { src: string } | null;
}

export interface HeroStory {
  eye: string;
  title: string;
  sub: string;
  href: string;
  cta: string;
  media: {
    type: "video" | "image";
    src: string;
    poster: string;
  } | null;
}

export interface ReelItem {
  video: string;
  poster: string;
  name: string;
  price: string;
  mrp: string;
  off: string;
  thumb: string;
  url: string;
}

export interface ReviewItem {
  quote: string;
  author: string;
  product: string;
  raw: string;
}

export interface HomeContent {
  stories: HeroStory[];
  categories: { name: string; href: string; img: string }[];
  grids: { heading: string; sub: string; moreHref: string; handles: string[] }[];
  reels: ReelItem[];
  reviews: ReviewItem[];
  stickyCats: { title: string; href: string; img: string }[];
  marqueeImgs: string[];
  contact: { whatsapp: string; email: string; phone: string };
}

export const allProducts: Product[] = (productsRaw as { products: Product[] }).products ?? [];
export const allCollections: Collection[] = (collectionsRaw as { collections: Collection[] }).collections ?? [];
export const homeContent: HomeContent = homeContentRaw as unknown as HomeContent;

/** Exact cleanTitle logic reverse-engineered from ydwc-main.js */
export function cleanTitle(t: string): string {
  const s = String(t || "")
    .split("|")[0]
    .trim()
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")")
    .replace(/\)([TSHJ])/g, ") $1");
  return s
    .replace(/ – /g, ", ")
    .replace(/–/g, ", ")
    .replace(/ - /g, ", ")
    .replace(/- /g, ", ")
    .replace(/  +/g, " ")
    .replace(/ ,/g, ",")
    .trim();
}

export function formatMoney(amount: number | string): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(num)) return `${siteConfig.currencyPrefix}0.00`;
  const formatted = num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${siteConfig.currencyPrefix}${formatted}`;
}

export function getProductByHandle(handle: string): Product | undefined {
  return allProducts.find((p) => p.handle === handle);
}

export function getProductsByHandles(handles: string[]): Product[] {
  const map = new Map(allProducts.map((p) => [p.handle, p]));
  const result: Product[] = [];
  for (const h of handles) {
    const p = map.get(h);
    if (p) result.push(p);
  }
  return result;
}

export function getProductPrice(product: Product): {
  price: number;
  compareAt: number | null;
  onSale: boolean;
  discountPct: number;
} {
  const v = product.variants[0];
  const price = v ? parseFloat(v.price) : 0;
  const compareAt = v?.compare_at_price ? parseFloat(v.compare_at_price) : null;
  const onSale = compareAt !== null && compareAt > price;
  const discountPct = onSale && compareAt ? Math.round(((compareAt - price) / compareAt) * 100) : 0;
  return { price, compareAt, onSale, discountPct };
}

export function getCollectionByHandle(handle: string): {
  collection: Collection;
  products: Product[];
} {
  if (handle === "all") {
    return {
      collection: {
        id: 0,
        title: "All Products",
        handle: "all",
        description: "Full YDWC streetwear catalog — cut, stitched, and finished in Mumbai.",
        products_count: allProducts.length,
      },
      products: allProducts,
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
  const matched = allProducts.filter((p) => {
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
    products: matched.length > 0 ? matched : allProducts.slice(0, 16),
  };
}

export function searchProducts(query: string): Product[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/);
  return allProducts.filter((p) => {
    const hay = `${p.title} ${p.handle} ${p.product_type} ${p.tags.join(" ")}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
