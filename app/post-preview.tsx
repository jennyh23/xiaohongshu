"use client";

import { useState, useMemo, useEffect } from "react";
import {
  X,
  Heart,
  Star,
  MessageCircle,
  Share2,
  Download,
  RotateCcw,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Grid3x3,
  GalleryHorizontal,
  Pencil,
  Languages,
  Loader2,
} from "lucide-react";
import JSZip from "jszip";

type Post = {
  title: string;
  body: string;
  hashtags: string[];
  layout: string;
  defaultMode: "grid" | "carousel";
  compositions: {
    carousel: string[];
    grid?: string[];
  };
};

export default function PostPreview({
  post,
  styleName,
  onClose,
  onRegenerate,
}: {
  post: Post;
  styleName: string;
  onClose: () => void;
  onRegenerate: () => void;
}) {
  const [mode, setMode] = useState<"grid" | "carousel">(post.defaultMode);
  const [slide, setSlide] = useState(0);
  const [copied, setCopied] = useState(false);
  const [savedSlide, setSavedSlide] = useState(false);
  // Editable copies of the caption so the user can tweak without
  // re-spending tokens. Synced back when the underlying `post` changes
  // (e.g. after a regenerate).
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(post.title);
  const [body, setBody] = useState(post.body);
  const [hashtagsText, setHashtagsText] = useState(post.hashtags.join(" "));
  // Translation state — cached locally so toggling on/off doesn't re-spend.
  const [translation, setTranslation] = useState<{
    title: string;
    body: string;
    hashtags: string[];
  } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);

  useEffect(() => {
    setTitle(post.title);
    setBody(post.body);
    setHashtagsText(post.hashtags.join(" "));
    setEditing(false);
    // New post → drop any cached translation; user must click again.
    setTranslation(null);
    setShowTranslation(false);
    setTranslateError(null);
  }, [post.title, post.body, post.hashtags]);

  const hashtags = useMemo(
    () =>
      hashtagsText
        .split(/[\s,，]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`)),
    [hashtagsText],
  );

  const slides = useMemo(() => {
    if (mode === "grid" && post.compositions.grid) return post.compositions.grid;
    return post.compositions.carousel;
  }, [mode, post.compositions]);

  const total = slides.length;
  const current = slides[Math.min(slide, total - 1)] ?? slides[0];
  const captionPlain = `${title}\n\n${body}\n\n${hashtags.join(" ")}`;
  const dateTag = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date());

  const hasGridMode = !!post.compositions.grid;

  function switchMode(next: "grid" | "carousel") {
    setMode(next);
    setSlide(0);
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(captionPlain);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  function saveCurrentSlide() {
    const url = current;
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `slide-${String(slide + 1).padStart(2, "0")}.jpg`;
    a.click();
    setSavedSlide(true);
    setTimeout(() => setSavedSlide(false), 1500);
  }

  async function toggleTranslate() {
    // If we already have a translation, just flip visibility.
    if (translation) {
      setShowTranslation((v) => !v);
      return;
    }
    setTranslating(true);
    setTranslateError(null);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, hashtags }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Translate failed");
      setTranslation(data.translation);
      setShowTranslation(true);
    } catch (e) {
      setTranslateError(e instanceof Error ? e.message : "Translate failed");
    } finally {
      setTranslating(false);
    }
  }

  async function saveAll() {
    const zip = new JSZip();
    slides.forEach((dataUrl, i) => {
      const base64 = dataUrl.split(",")[1] ?? "";
      zip.file(`slide-${String(i + 1).padStart(2, "0")}.jpg`, base64, {
        base64: true,
      });
    });
    zip.file("caption.txt", captionPlain);
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xhs-post-${Date.now()}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center px-4 py-6 animate-fade"
      onClick={onClose}
    >
      {/* Close pill (top-left, off-modal) */}
      <button
        type="button"
        onClick={onClose}
        className="absolute top-6 left-6 inline-flex items-center gap-1 bg-red text-white rounded-2xl px-3 py-2 hover:bg-red-deep transition-colors shadow"
        aria-label="Close preview"
      >
        <X size={16} />
        <span className="text-sm font-bold tracking-tight">书</span>
      </button>

      <div
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[88vh] overflow-hidden flex animate-slide"
        onClick={(e) => e.stopPropagation()}
      >
        {/* LEFT: photo carousel (~60%) */}
        <div className="relative bg-black w-[60%] shrink-0 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current}
            alt={`Slide ${slide + 1} of ${total}`}
            className="max-w-full max-h-[88vh] object-contain select-none"
            draggable={false}
          />

          {/* Top-right: mode toggle (only when grid is available) */}
          {hasGridMode ? (
            <div className="absolute top-3 right-3 inline-flex items-center bg-black/55 backdrop-blur rounded-full p-1 gap-1">
              <button
                type="button"
                onClick={() => switchMode("grid")}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs transition-colors ${
                  mode === "grid"
                    ? "bg-white text-text"
                    : "text-white/85 hover:text-white"
                }`}
                title="One cover slide with 4-grid"
              >
                <Grid3x3 size={12} />
                Grid
              </button>
              <button
                type="button"
                onClick={() => switchMode("carousel")}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs transition-colors ${
                  mode === "carousel"
                    ? "bg-white text-text"
                    : "text-white/85 hover:text-white"
                }`}
                title="Each photo as its own slide"
              >
                <GalleryHorizontal size={12} />
                Carousel
              </button>
            </div>
          ) : null}

          {/* Top-left: slide count */}
          <div className="absolute top-3 left-3 bg-black/55 backdrop-blur text-white text-[11px] font-medium rounded-full px-2.5 py-1">
            {slide + 1} / {total}
          </div>

          {/* Bottom-right corner: save current slide */}
          <button
            type="button"
            onClick={saveCurrentSlide}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/95 hover:bg-white text-text text-xs font-medium transition-colors shadow"
            title="Save this slide"
          >
            {savedSlide ? (
              <>
                <Check size={13} />
                Saved
              </>
            ) : (
              <>
                <Download size={13} />
                Save slide
              </>
            )}
          </button>

          {/* Prev / next */}
          {total > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setSlide((s) => (s - 1 + total) % total)}
                className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center transition-colors"
                aria-label="Previous"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => setSlide((s) => (s + 1) % total)}
                className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center transition-colors"
                aria-label="Next"
              >
                <ChevronRight size={18} />
              </button>
              <div className="absolute bottom-12 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
                {slides.map((_, i) => (
                  <span
                    key={i}
                    className={`block h-1.5 rounded-full transition-all ${
                      i === slide ? "bg-white w-5" : "bg-white/55 w-1.5"
                    }`}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>

        {/* RIGHT: caption panel (~40%) */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Author row */}
          <div className="px-6 pt-6 pb-4 flex items-center gap-3 border-b border-border">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-red-tint to-red/35 flex items-center justify-center text-red font-bold text-sm">
              {styleName.slice(0, 1).toUpperCase()}
            </div>
            <span className="flex-1 min-w-0 text-sm font-medium truncate">
              @you · {styleName}
            </span>
            <span className="inline-flex items-center bg-red text-white text-xs font-medium rounded-full px-3 py-1.5 cursor-default">
              Follow
            </span>
          </div>

          {/* Caption body — view or edit */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {editing ? (
              <div className="space-y-3 animate-fade">
                <div>
                  <label className="font-mono text-[10px] uppercase tracking-[0.18em] text-text-muted block mb-1.5">
                    Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-bg-2 border border-border focus:border-red rounded-md px-3 py-2 text-sm font-semibold text-text focus:outline-none focus-red transition-colors"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase tracking-[0.18em] text-text-muted block mb-1.5">
                    Body
                  </label>
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    rows={12}
                    className="w-full bg-bg-2 border border-border focus:border-red rounded-md px-3 py-2 text-sm text-text leading-relaxed focus:outline-none focus-red transition-colors resize-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase tracking-[0.18em] text-text-muted block mb-1.5">
                    Hashtags (space-separated)
                  </label>
                  <textarea
                    value={hashtagsText}
                    onChange={(e) => setHashtagsText(e.target.value)}
                    rows={2}
                    className="w-full bg-bg-2 border border-border focus:border-red rounded-md px-3 py-2 text-sm text-link leading-relaxed focus:outline-none focus-red transition-colors resize-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="inline-flex items-center gap-1.5 text-xs text-red hover:text-red-deep font-medium transition-colors"
                >
                  <Check size={13} />
                  Done editing
                </button>
              </div>
            ) : (
              <>
                <h2 className="text-base font-semibold text-text leading-snug mb-3">
                  {title}
                </h2>
                <CaptionBody body={body} />
                {hashtags.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-x-1.5 gap-y-1.5">
                    {hashtags.map((tag, i) => (
                      <span
                        key={`${tag}-${i}`}
                        className="text-link text-sm hover:underline cursor-default"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}

                <p className="mt-5 text-xs text-text-dim">
                  Edited {dateTag} · {total} {total === 1 ? "slide" : "slides"}{" "}
                  · {mode}
                </p>

                {/* English translation panel — visible when toggled on. */}
                {showTranslation && translation ? (
                  <div className="mt-5 rounded-lg bg-bg-2 border border-border px-4 py-3 animate-fade">
                    <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-text-muted mb-2">
                      English translation
                    </div>
                    <h3 className="text-sm font-semibold text-text leading-snug mb-2">
                      {translation.title}
                    </h3>
                    <CaptionBody body={translation.body} />
                    {translation.hashtags.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-x-1.5 gap-y-1.5">
                        {translation.hashtags.map((tag, i) => (
                          <span
                            key={`${tag}-${i}`}
                            className="text-link/85 text-xs cursor-default"
                          >
                            {tag.startsWith("#") ? tag : `#${tag}`}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {translateError ? (
                  <p className="mt-3 text-xs text-red-deep bg-red-tint rounded-md px-3 py-2">
                    {translateError}
                  </p>
                ) : null}
              </>
            )}
          </div>

          {/* Action bar */}
          <div className="px-4 py-3 border-t border-border space-y-2">
            {/* Row 1: Edit + Translate + Regenerate (caption-level actions) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full text-sm font-medium transition-colors ${
                  editing
                    ? "bg-red-tint text-red-deep hover:bg-red-tint"
                    : "bg-surface hover:bg-surface-2 text-text"
                }`}
                title="Tweak the caption inline (no API call)"
              >
                <Pencil size={14} />
                {editing ? "Editing" : "Edit"}
              </button>
              <button
                type="button"
                onClick={toggleTranslate}
                disabled={translating}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full text-sm font-medium transition-colors disabled:opacity-60 ${
                  showTranslation && translation
                    ? "bg-red-tint text-red-deep hover:bg-red-tint"
                    : "bg-surface hover:bg-surface-2 text-text"
                }`}
                title="See the caption in English (~$0.0005)"
              >
                {translating ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Languages size={14} />
                )}
                {translating
                  ? "Translating"
                  : showTranslation && translation
                    ? "Hide English"
                    : "Translate"}
              </button>
              <button
                type="button"
                onClick={onRegenerate}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full bg-surface hover:bg-surface-2 text-sm font-medium text-text transition-colors"
                title="Regenerate the caption (~$0.03–0.06)"
              >
                <RotateCcw size={14} />
                Regenerate
              </button>
            </div>
            {/* Row 2: Copy + Save (export actions) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyCaption}
                className="flex-1 inline-flex items-center justify-center gap-2 h-10 rounded-full bg-surface hover:bg-surface-2 text-sm font-medium transition-colors"
              >
                {copied ? (
                  <>
                    <Check size={15} />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={15} />
                    Copy caption
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={saveAll}
                className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-red hover:bg-red-deep text-white text-sm font-medium transition-colors"
                title="Save all slides + caption as a zip"
              >
                <Download size={15} />
                Save all
              </button>
            </div>
            {/* Decorative XHS-style icons */}
            <div className="hidden lg:flex items-center justify-center gap-3 text-text-dim pt-1">
              <Heart size={13} />
              <Star size={13} />
              <MessageCircle size={13} />
              <Share2 size={13} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CaptionBody({ body }: { body: string }) {
  const lines = body.split("\n");
  return (
    <div className="text-sm leading-relaxed text-text whitespace-pre-wrap">
      {lines.map((line, i) => (
        <p key={i} className={line.trim() === "" ? "h-3" : ""}>
          {linkifyHashtags(line)}
        </p>
      ))}
    </div>
  );
}

function linkifyHashtags(line: string) {
  const parts = line.split(/(#[^\s#]+)/g);
  return parts.map((p, i) =>
    p.startsWith("#") ? (
      <span key={i} className="text-link">
        {p}
      </span>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}
