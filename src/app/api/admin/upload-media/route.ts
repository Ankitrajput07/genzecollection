import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getCloudinaryConfig, uploadToCloudinary } from "@/lib/cloudinary";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const MAX_VIDEO_BYTES = 95 * 1024 * 1024; // 95 MB (Cloudinary free tier allows up to 100MB videos)
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) {
      return NextResponse.json(
        { error: "Only video (.mp4, .webm, .mov) or image files are allowed." },
        { status: 400 }
      );
    }

    const limit = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > limit) {
      return NextResponse.json(
        { error: `File is too large. Max size is ${isVideo ? "95MB" : "10MB"}.` },
        { status: 400 }
      );
    }

    const useCloudinary = getCloudinaryConfig().configured;
    if (useCloudinary) {
      const result = await uploadToCloudinary(file, {
        folder: isVideo ? "genze/hero-videos" : "genze/hero-posters",
        resourceType: isVideo ? "video" : "image",
      });
      return NextResponse.json(
        {
          url: result.url,
          mediaType: isVideo ? "video" : "image",
          provider: "cloudinary",
        },
        { status: 201 }
      );
    }

    // Fallback to Supabase Storage if Cloudinary is not configured
    const ext =
      file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ||
      (isVideo ? "mp4" : "jpg");
    const safeName = file.name
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 40);
    const folder = isVideo ? "hero-videos" : "hero-posters";
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadErr } = await supabaseAdmin.storage
      .from("store-media")
      .upload(path, Buffer.from(arrayBuffer), {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 500 });
    }

    const { data: pub } = supabaseAdmin.storage.from("store-media").getPublicUrl(path);
    return NextResponse.json(
      {
        url: pub?.publicUrl || "",
        mediaType: isVideo ? "video" : "image",
        provider: "supabase",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Media upload failed." },
      { status: 500 }
    );
  }
}
