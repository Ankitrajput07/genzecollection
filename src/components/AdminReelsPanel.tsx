"use client";

import React, { useState } from "react";
import { formatMoney, homeContent, type ReelItem } from "@/lib/catalog";
import { uploadAdminMedia } from "@/lib/clientUpload";

interface ProductOptionItem {
  id: number;
  handle: string;
  title: string;
  price: number;
  compare_at_price: number | null;
  image_url: string;
}

interface Props {
  initialReels?: ReelItem[] | null;
  products: ProductOptionItem[];
  onSaved: (reels: ReelItem[]) => void;
  flash: (msg: string) => void;
}

export function AdminReelsPanel({ initialReels, products, onSaved, flash }: Props) {
  const [reels, setReels] = useState<ReelItem[]>(
    Array.isArray(initialReels) ? initialReels : homeContent.reels
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateReel = (idx: number, patch: Partial<ReelItem>) => {
    setReels((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const linkProduct = (idx: number, handle: string) => {
    const prod = products.find((p) => p.handle === handle);
    if (!prod) return;
    const price = Number(prod.price) || 0;
    const mrp = prod.compare_at_price ? Number(prod.compare_at_price) : null;
    const off =
      mrp && mrp > price ? `${Math.round(((mrp - price) / mrp) * 100)}% OFF` : "";

    updateReel(idx, {
      name: prod.title,
      price: formatMoney(price),
      mrp: mrp && mrp > price ? formatMoney(mrp) : "",
      off,
      thumb: prod.image_url || "",
      url: `/products/${prod.handle}`,
    });
  };

  const handleUpload = async (idx: number, kind: "video" | "poster", file: File) => {
    const key = `${idx}-${kind}`;
    setUploadingKey(key);
    try {
      const isVid = kind === "video";
      const res = await uploadAdminMedia(file, {
        folder: isVid ? "genze/reels" : "genze/hero-posters",
        resourceType: isVid ? "video" : "image",
      });
      if (isVid) {
        updateReel(idx, { video: res.url });
        flash("Reel video uploaded directly to Cloudinary! Click Save & Publish.");
      } else {
        updateReel(idx, { poster: res.url });
        flash("Reel poster uploaded!");
      }
    } catch (err) {
      flash(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingKey(null);
    }
  };

  const moveReel = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= reels.length) return;
    setReels((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const addReel = () => {
    const firstProd = products[0];
    const price = firstProd ? Number(firstProd.price) || 0 : 999;
    const mrp = firstProd?.compare_at_price ? Number(firstProd.compare_at_price) : null;
    const off = mrp && mrp > price ? `${Math.round(((mrp - price) / mrp) * 100)}% OFF` : "";

    setReels((prev) => [
      {
        video: "",
        poster: firstProd?.image_url || "",
        name: firstProd?.title || "New Product Reel",
        price: formatMoney(price),
        mrp: mrp && mrp > price ? formatMoney(mrp) : "",
        off,
        thumb: firstProd?.image_url || "",
        url: firstProd ? `/products/${firstProd.handle}` : "/collections/all",
      },
      ...prev,
    ]);
  };

  const removeReel = (idx: number) => {
    setReels((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shoppable_reels: reels }),
      });
      const data = await res.json();
      if (res.ok) {
        onSaved(reels);
        flash("Product Videos (Reels) published live to Homepage!");
      } else {
        flash(data.error || "Failed to save product reels.");
      }
    } catch {
      flash("Network error saving product reels.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="sh-head">
        <div>
          <h1 className="sh-title">Product Videos (Shoppable Reels)</h1>
          <p style={{ fontSize: "12.5px", color: "#666", marginTop: "4px" }}>
            Add, link to any product page, reorder, or remove videos in the Homepage VIDEOS section.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="sh-btn" onClick={addReel}>
            + Add Product Video
          </button>
          <button
            type="button"
            className="sh-btn sh-btn-primary"
            disabled={saving}
            onClick={handleSave}
          >
            {saving ? "Publishing..." : "Save & Publish Live"}
          </button>
        </div>
      </div>

      {reels.length === 0 ? (
        <div className="sh-card sh-card-pad" style={{ textAlign: "center", padding: "36px" }}>
          <p style={{ color: "#666", marginBottom: "12px" }}>
            No product videos yet. Click &ldquo;+ Add Product Video&rdquo; to add one, or Save to hide the section.
          </p>
          <button type="button" className="sh-btn sh-btn-primary" onClick={addReel}>
            + Add First Product Video
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {reels.map((reel, idx) => {
            const currentHandle = reel.url?.startsWith("/products/")
              ? reel.url.replace("/products/", "")
              : "";
            return (
              <div key={idx} className="sh-card sh-card-pad sh-hero-card">
                {/* Preview */}
                <div className="sh-hero-preview">
                  <div style={{ position: "relative", aspectRatio: "9 / 15", background: "#111", borderRadius: "8px", overflow: "hidden" }}>
                    {reel.video ? (
                      <video
                        key={reel.video}
                        src={reel.video}
                        poster={reel.poster || undefined}
                        muted
                        playsInline
                        loop
                        autoPlay
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : reel.poster ? (
                      <img src={reel.poster} alt={reel.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <div style={{ color: "#aaa", fontSize: "12px", padding: "16px", textAlign: "center", paddingTop: "65%" }}>
                        Upload .mp4 video
                      </div>
                    )}
                    <div style={{ position: "absolute", top: "8px", left: "8px", background: "rgba(0,0,0,0.72)", color: "#fff", padding: "3px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 700 }}>
                      Reel #{idx + 1}
                    </div>
                    {reel.off && (
                      <div style={{ position: "absolute", top: "8px", right: "8px", background: "#111", color: "#fff", padding: "3px 7px", borderRadius: "4px", fontSize: "10.5px", fontWeight: 700 }}>
                        {reel.off}
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
                    <button type="button" className="sh-btn" style={{ flex: 1, fontSize: "11px" }} disabled={idx === 0} onClick={() => moveReel(idx, -1)}>
                      ↑ Up
                    </button>
                    <button type="button" className="sh-btn" style={{ flex: 1, fontSize: "11px" }} disabled={idx === reels.length - 1} onClick={() => moveReel(idx, 1)}>
                      ↓ Down
                    </button>
                    <button type="button" className="sh-btn sh-btn-danger" style={{ fontSize: "11px" }} onClick={() => removeReel(idx)}>
                      Remove
                    </button>
                  </div>
                </div>

                {/* Editor */}
                <div style={{ display: "grid", gap: "12px" }}>
                  <div className="sh-field">
                    <label>Link to Store Product (Auto-fills Name, Price, Photo &amp; View Product Button)</label>
                    <select
                      className="sh-select"
                      value={currentHandle}
                      onChange={(e) => linkProduct(idx, e.target.value)}
                    >
                      <option value="">— Select a product to auto-link —</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.handle}>
                          {p.title} ({formatMoney(p.price)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sh-grid-2">
                    <div className="sh-field">
                      <label>Product Display Name</label>
                      <input className="sh-input" value={reel.name} onChange={(e) => updateReel(idx, { name: e.target.value })} />
                    </div>
                    <div className="sh-field">
                      <label>Product Details Page Link (View Product Button)</label>
                      <input className="sh-input" value={reel.url} onChange={(e) => updateReel(idx, { url: e.target.value })} placeholder="/products/your-product-handle" />
                    </div>
                  </div>

                  <div className="sh-grid-2">
                    <div className="sh-field">
                      <label>Price Text &amp; MRP</label>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                        <input className="sh-input" value={reel.price} onChange={(e) => updateReel(idx, { price: e.target.value })} placeholder="Rs. 1,499.00" />
                        <input className="sh-input" value={reel.mrp} onChange={(e) => updateReel(idx, { mrp: e.target.value })} placeholder="Rs. 2,499.00" />
                      </div>
                    </div>
                    <div className="sh-field">
                      <label>Discount Badge (e.g. 50% OFF)</label>
                      <input className="sh-input" value={reel.off} onChange={(e) => updateReel(idx, { off: e.target.value })} placeholder="50% OFF" />
                    </div>
                  </div>

                  <div className="sh-field">
                    <label>Upload Reel Video (.mp4) &amp; Poster to Cloudinary</label>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <label className="sh-btn sh-btn-primary" style={{ cursor: "pointer" }}>
                        {uploadingKey === `${idx}-video` ? "Uploading Video..." : "Upload Video (.mp4)"}
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          style={{ display: "none" }}
                          disabled={uploadingKey !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUpload(idx, "video", f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <label className="sh-btn" style={{ cursor: "pointer" }}>
                        {uploadingKey === `${idx}-poster` ? "Uploading Poster..." : "Upload Poster Image"}
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: "none" }}
                          disabled={uploadingKey !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUpload(idx, "poster", f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="sh-grid-2">
                    <div className="sh-field">
                      <label>Video URL (.mp4)</label>
                      <input className="sh-input" value={reel.video} onChange={(e) => updateReel(idx, { video: e.target.value })} placeholder="https://res.cloudinary.com/..." />
                    </div>
                    <div className="sh-field">
                      <label>Product Thumbnail URL</label>
                      <input className="sh-input" value={reel.thumb} onChange={(e) => updateReel(idx, { thumb: e.target.value })} placeholder="https://..." />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
