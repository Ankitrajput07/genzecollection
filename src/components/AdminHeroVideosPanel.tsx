"use client";

import React, { useState } from "react";
import { homeContent, type HeroStory } from "@/lib/catalog";
import { uploadAdminMedia } from "@/lib/clientUpload";

interface Props {
  initialStories?: HeroStory[] | null;
  onSaved: (stories: HeroStory[]) => void;
  flash: (msg: string) => void;
}

export function AdminHeroVideosPanel({ initialStories, onSaved, flash }: Props) {
  const [stories, setStories] = useState<HeroStory[]>(
    Array.isArray(initialStories) && initialStories.length > 0
      ? initialStories
      : homeContent.stories
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateSlide = (idx: number, patch: Partial<HeroStory>) => {
    setStories((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const updateMedia = (
    idx: number,
    patch: Partial<{ type: "video" | "image"; src: string; poster: string }>
  ) => {
    setStories((prev) =>
      prev.map((s, i) =>
        i === idx
          ? {
              ...s,
              media: {
                type: s.media?.type || "video",
                src: s.media?.src || "",
                poster: s.media?.poster || "",
                ...patch,
              },
            }
          : s
      )
    );
  };

  const handleUpload = async (idx: number, kind: "video" | "poster", file: File) => {
    const key = `${idx}-${kind}`;
    setUploadingKey(key);
    try {
      const isVid = kind === "video" && file.type.startsWith("video/");
      const res = await uploadAdminMedia(file, {
        folder: isVid ? "genze/hero-videos" : "genze/hero-posters",
        resourceType: isVid ? "video" : "image",
      });
      if (kind === "video") {
        updateMedia(idx, { type: res.mediaType === "image" ? "image" : "video", src: res.url });
        flash("Video uploaded directly to Cloudinary! Click Save & Publish to update Homepage.");
      } else {
        updateMedia(idx, { poster: res.url });
        flash("Poster image uploaded!");
      }
    } catch (err) {
      flash(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingKey(null);
    }
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= stories.length) return;
    setStories((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const addSlide = () => {
    setStories((prev) => [
      ...prev,
      {
        eye: "Now live",
        title: "NEW DROP",
        sub: "Rs. 1499.00",
        href: "/collections/all",
        cta: "Buy now",
        media: { type: "video", src: "", poster: "" },
      },
    ]);
  };

  const removeSlide = (idx: number) => {
    if (stories.length <= 1) {
      flash("Keep at least 1 hero slide.");
      return;
    }
    setStories((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hero_stories: stories }),
      });
      const data = await res.json();
      if (res.ok) {
        onSaved(stories);
        flash("Hero videos published live to Homepage!");
      } else {
        flash(data.error || "Failed to save hero videos.");
      }
    } catch {
      flash("Network error saving hero videos.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="sh-head">
        <div>
          <h1 className="sh-title">Homepage Hero Videos &amp; Banners</h1>
          <p style={{ fontSize: "12.5px", color: "#666", marginTop: "4px" }}>
            Upload .mp4 videos or paste URLs for your homepage SplitHero slider. Changes publish instantly.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" className="sh-btn" onClick={addSlide}>
            + Add Hero Slide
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

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {stories.map((slide, idx) => (
          <div key={idx} className="sh-card sh-card-pad sh-hero-card">
            {/* Live Preview */}
            <div className="sh-hero-preview">
              <div style={{ position: "relative", aspectRatio: "9 / 14", background: "#111", borderRadius: "8px", overflow: "hidden" }}>
                {slide.media?.type === "video" && slide.media?.src ? (
                  <video
                    key={slide.media.src}
                    src={slide.media.src}
                    poster={slide.media.poster || undefined}
                    muted
                    playsInline
                    loop
                    autoPlay
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : slide.media?.poster || slide.media?.src ? (
                  <img
                    src={slide.media.poster || slide.media.src}
                    alt={slide.title}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <div style={{ color: "#aaa", fontSize: "12px", padding: "16px", textAlign: "center", paddingTop: "60%" }}>
                    No video yet
                  </div>
                )}
                <div style={{ position: "absolute", top: "8px", left: "8px", background: "rgba(0,0,0,0.7)", color: "#fff", padding: "3px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 700 }}>
                  Slide #{idx + 1}
                </div>
              </div>

              <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
                <button type="button" className="sh-btn" style={{ flex: 1, fontSize: "11px" }} disabled={idx === 0} onClick={() => moveSlide(idx, -1)}>
                  ↑ Up
                </button>
                <button type="button" className="sh-btn" style={{ flex: 1, fontSize: "11px" }} disabled={idx === stories.length - 1} onClick={() => moveSlide(idx, 1)}>
                  ↓ Down
                </button>
                <button type="button" className="sh-btn" style={{ color: "#b91c1c", fontSize: "11px" }} onClick={() => removeSlide(idx)}>
                  Delete
                </button>
              </div>
            </div>

            {/* Editor Form */}
            <div style={{ display: "grid", gap: "12px" }}>
              <div className="sh-grid-2">
                <div className="sh-field">
                  <label>Eyebrow Label</label>
                  <input className="sh-input" value={slide.eye} onChange={(e) => updateSlide(idx, { eye: e.target.value })} placeholder="Now live" />
                </div>
                <div className="sh-field">
                  <label>Headline Title</label>
                  <input className="sh-input" value={slide.title} onChange={(e) => updateSlide(idx, { title: e.target.value })} placeholder="LEATHER JACKET" />
                </div>
              </div>

              <div className="sh-grid-2">
                <div className="sh-field">
                  <label>Subtitle / Price</label>
                  <input className="sh-input" value={slide.sub} onChange={(e) => updateSlide(idx, { sub: e.target.value })} placeholder="Rs. 1499.00" />
                </div>
                <div className="sh-field">
                  <label>Button Text &amp; Link</label>
                  <div className="sh-cta-row">
                    <input className="sh-input" value={slide.cta} onChange={(e) => updateSlide(idx, { cta: e.target.value })} placeholder="Buy now" />
                    <input className="sh-input" value={slide.href} onChange={(e) => updateSlide(idx, { href: e.target.value })} placeholder="/collections/racing-jacket-1" />
                  </div>
                </div>
              </div>

              <div className="sh-field">
                <label>Media Type &amp; Video / Image Upload</label>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <select
                    className="sh-select"
                    style={{ width: "120px" }}
                    value={slide.media?.type || "video"}
                    onChange={(e) => updateMedia(idx, { type: e.target.value === "image" ? "image" : "video" })}
                  >
                    <option value="video">Video (.mp4)</option>
                    <option value="image">Image</option>
                  </select>

                  <label className="sh-btn sh-btn-primary" style={{ cursor: "pointer" }}>
                    {uploadingKey === `${idx}-video` ? "Uploading Video..." : "Upload Video (.mp4)"}
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,image/*"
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

              <div className="sh-field">
                <label>Video / Media URL</label>
                <input
                  className="sh-input"
                  value={slide.media?.src || ""}
                  onChange={(e) => updateMedia(idx, { src: e.target.value })}
                  placeholder="https://... or /videos/hero-1.mp4"
                />
              </div>

              <div className="sh-field">
                <label>Poster Thumbnail URL (shown while video loads)</label>
                <input
                  className="sh-input"
                  value={slide.media?.poster || ""}
                  onChange={(e) => updateMedia(idx, { poster: e.target.value })}
                  placeholder="https://..."
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
