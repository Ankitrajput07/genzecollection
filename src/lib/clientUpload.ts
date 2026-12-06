"use client";

function withAutoOpt(url: string): string {
  if (!url.includes("/upload/")) return url;
  return url.replace("/upload/", "/upload/f_auto,q_auto/");
}

export async function uploadAdminMedia(
  file: File,
  opts: {
    folder: "genze/products" | "genze/hero-videos" | "genze/hero-posters" | "genze/reels";
    resourceType: "image" | "video";
  }
): Promise<{ url: string; mediaType: "image" | "video" }> {
  // 1. Request a short-lived signed upload token from our admin-protected API
  const signRes = await fetch("/api/admin/cloudinary-sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opts),
  });

  if (signRes.status === 401) {
    throw new Error("Admin session expired. Please log in again.");
  }

  const signData = await signRes.json();

  // 2. Direct browser -> Cloudinary upload (bypasses Vercel 4.5MB serverless payload limit!)
  if (signRes.ok && signData?.configured && signData.signature) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("api_key", signData.apiKey);
    fd.append("timestamp", String(signData.timestamp));
    fd.append("folder", signData.folder);
    fd.append("signature", signData.signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(signData.cloudName)}/${signData.resourceType}/upload`;
    const upRes = await fetch(endpoint, { method: "POST", body: fd });
    const upData = await upRes.json();

    if (!upRes.ok || !upData?.secure_url) {
      throw new Error(upData?.error?.message || `Cloudinary upload failed (${upRes.status})`);
    }

    return {
      url: withAutoOpt(String(upData.secure_url)),
      mediaType: opts.resourceType,
    };
  }

  // 3. Fallback to server-side upload route (Supabase Storage)
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/admin/upload-media", { method: "POST", body: fd });
  const data = await res.json();
  if (!res.ok || !data?.url) {
    throw new Error(data?.error || "Upload failed.");
  }
  return {
    url: String(data.url),
    mediaType: data.mediaType === "video" ? "video" : "image",
  };
}
