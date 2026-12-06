import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getCloudinaryConfig, uploadToCloudinary } from "@/lib/cloudinary";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const formData = await request.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json({ error: "No image files uploaded." }, { status: 400 });
    }

    const useCloudinary = getCloudinaryConfig().configured;
    const uploadedUrls: string[] = [];

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        return NextResponse.json(
          { error: `"${file.name}" is not a valid image file.` },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${file.name}" exceeds the 10MB size limit.` },
          { status: 400 }
        );
      }

      if (useCloudinary) {
        const result = await uploadToCloudinary(file, {
          folder: "genze/products",
          resourceType: "image",
        });
        uploadedUrls.push(result.url);
      } else {
        const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const safeName = file.name
          .replace(/\.[^.]+$/, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 40);
        const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName}.${ext}`;

        const arrayBuffer = await file.arrayBuffer();
        const { error: uploadErr } = await supabaseAdmin.storage
          .from("product-images")
          .upload(path, Buffer.from(arrayBuffer), {
            contentType: file.type,
            upsert: false,
          });

        if (uploadErr) {
          return NextResponse.json({ error: uploadErr.message }, { status: 500 });
        }

        const { data: pub } = supabaseAdmin.storage.from("product-images").getPublicUrl(path);
        if (pub?.publicUrl) uploadedUrls.push(pub.publicUrl);
      }
    }

    return NextResponse.json(
      { urls: uploadedUrls, provider: useCloudinary ? "cloudinary" : "supabase" },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Image upload failed." },
      { status: 500 }
    );
  }
}
