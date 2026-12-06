import crypto from "crypto";

export function getCloudinaryConfig() {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();
  return {
    cloudName,
    apiKey,
    apiSecret,
    configured: Boolean(cloudName && apiKey && apiSecret),
  };
}

/**
 * Injects Cloudinary automatic format & quality optimization (f_auto,q_auto)
 * into a secure_url so images serve as WebP/AVIF and videos stream smoothly.
 */
function withAutoOptimization(secureUrl: string): string {
  if (!secureUrl.includes("/upload/")) return secureUrl;
  return secureUrl.replace("/upload/", "/upload/f_auto,q_auto/");
}

export async function uploadToCloudinary(
  file: File,
  opts: { folder: string; resourceType: "image" | "video" }
): Promise<{ url: string; publicId: string }> {
  const cfg = getCloudinaryConfig();
  if (!cfg.configured) {
    throw new Error("Cloudinary credentials are not configured.");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  // Cloudinary signature: alphabetical params joined with & + api_secret, SHA-1 hex
  const stringToSign = `folder=${opts.folder}&timestamp=${timestamp}${cfg.apiSecret}`;
  const signature = crypto.createHash("sha1").update(stringToSign).digest("hex");

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", cfg.apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", opts.folder);
  formData.append("signature", signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${opts.resourceType}/upload`;
  const res = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

  const data = await res.json();
  if (!res.ok || !data?.secure_url) {
    throw new Error(data?.error?.message || `Cloudinary upload failed (${res.status})`);
  }

  return {
    url: withAutoOptimization(String(data.secure_url)),
    publicId: String(data.public_id || ""),
  };
}
