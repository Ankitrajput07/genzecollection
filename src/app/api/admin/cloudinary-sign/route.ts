import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getCloudinaryConfig } from "@/lib/cloudinary";

const ALLOWED_FOLDERS = new Set([
  "genze/products",
  "genze/hero-videos",
  "genze/hero-posters",
  "genze/reels",
]);

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const cfg = getCloudinaryConfig();
  if (!cfg.configured) {
    return NextResponse.json({ configured: false });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const requestedFolder = String(body.folder || "genze/products").trim();
    const folder = ALLOWED_FOLDERS.has(requestedFolder) ? requestedFolder : "genze/products";
    const resourceType = body.resourceType === "video" ? "video" : "image";

    const timestamp = Math.floor(Date.now() / 1000);
    const stringToSign = `folder=${folder}&timestamp=${timestamp}${cfg.apiSecret}`;
    const signature = crypto.createHash("sha1").update(stringToSign).digest("hex");

    return NextResponse.json({
      configured: true,
      cloudName: cfg.cloudName,
      apiKey: cfg.apiKey,
      timestamp,
      signature,
      folder,
      resourceType,
    });
  } catch {
    return NextResponse.json({ error: "Could not sign upload request" }, { status: 400 });
  }
}
