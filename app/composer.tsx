"use client";

import { useState, useCallback, useMemo } from "react";
import { useDropzone } from "react-dropzone";

// Detect HEIC/HEIF on filename OR mime. Browsers don't render HEIC
// natively, so we convert these to JPEG client-side via heic2any
// (libheif compiled to WASM, no server dependency).
function isHeic(file: File): boolean {
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  return (
    name.endsWith(".heic") ||
    name.endsWith(".heif") ||
    type === "image/heic" ||
    type === "image/heif" ||
    type === "image/heic-sequence" ||
    type === "image/heif-sequence"
  );
}

async function heicToJpeg(file: File): Promise<File> {
  // Server-side conversion via sharp/libvips. Modern iPhone HEICs are
  // HEVC-encoded and trip up most client-side WASM decoders, but
  // libvips handles them cleanly.
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/convert-heic", { method: "POST", body: fd });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error ?? `HEIC conversion failed (${res.status})`);
  }
  const blob = await res.blob();
  const newName = file.name.replace(/\.(heic|heif)$/i, ".jpg");
  return new File([blob], newName, { type: "image/jpeg" });
}
import {
  Plus,
  Search,
  Sparkles,
  Image as ImageIcon,
  RotateCcw,
  X,
  GripVertical,
  Loader2,
} from "lucide-react";
import type { Style } from "@/lib/styles";
import { saveSession } from "@/lib/history";
import PostPreview from "./post-preview";

type Photo = {
  id: string;
  file: File;
  url: string; // object URL for preview
  note: string;
};

type GeneratedPost = {
  title: string;
  body: string;
  hashtags: string[];
  layout: "grid-2x2" | "carousel" | "hero" | "side-by-side" | "one-plus-two";
  defaultMode: "grid" | "carousel";
  compositions: {
    carousel: string[]; // every photo as its own slide
    grid?: string[]; // 4+ photos only: 2×2 cover (+ tail slides for 5+)
  };
};

export default function Composer({ styles }: { styles: Style[] }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [activeStyle, setActiveStyle] = useState<string>(
    styles[0]?.name ?? "travel",
  );
  const [generating, setGenerating] = useState(false);
  const [converting, setConverting] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [post, setPost] = useState<GeneratedPost | null>(null);

  const onDrop = useCallback(async (accepted: File[]) => {
    setError(null);
    // Detect HEIC files up front so we can show a "converting…" pill
    // while they're being decoded. JPEG/PNG/WEBP pass through instantly.
    const heicCount = accepted.filter(isHeic).length;
    if (heicCount > 0) setConverting((c) => c + heicCount);

    for (const f of accepted) {
      try {
        const usable = isHeic(f) ? await heicToJpeg(f) : f;
        setPhotos((cur) => [
          ...cur,
          {
            id: crypto.randomUUID(),
            file: usable,
            url: URL.createObjectURL(usable),
            note: "",
          },
        ]);
      } catch (e) {
        console.warn("[composer] heic conversion failed", f.name, e);
        setError(
          `Couldn't read ${f.name} — try saving as JPEG and dropping again.`,
        );
      } finally {
        if (isHeic(f)) setConverting((c) => Math.max(0, c - 1));
      }
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    // Accept all common image formats including iPhone HEIC. HEIC files
    // get converted to JPEG in `onDrop` before they hit state.
    accept: {
      "image/*": [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"],
    },
    noClick: true,
    noKeyboard: true,
  });

  function updateNote(id: string, note: string) {
    setPhotos((cur) => cur.map((p) => (p.id === id ? { ...p, note } : p)));
  }

  function removePhoto(id: string) {
    setPhotos((cur) => {
      const removed = cur.find((p) => p.id === id);
      if (removed) URL.revokeObjectURL(removed.url);
      return cur.filter((p) => p.id !== id);
    });
  }

  function reorder(fromIdx: number, toIdx: number) {
    setPhotos((cur) => {
      const next = [...cur];
      const [m] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, m);
      return next;
    });
  }

  const canGenerate = photos.length > 0 && !generating;

  async function generate() {
    if (!canGenerate) return;
    setGenerating(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("style", activeStyle);
      const notes = photos.map((p) => p.note);
      fd.append("notes", JSON.stringify(notes));
      photos.forEach((p) => fd.append("photos", p.file));

      const res = await fetch("/api/generate", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed");
      const fresh = data.post as GeneratedPost;
      setPost(fresh);
      // Persist to IndexedDB so the user can come back to it after a
      // refresh / switch / next-day. Best-effort: failures don't block.
      saveSession(activeStyle, fresh).catch((e) =>
        console.warn("[history] save failed", e),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  function reset() {
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos([]);
    setPost(null);
    setError(null);
  }

  const activeStyleObj = useMemo(
    () => styles.find((s) => s.name === activeStyle) ?? styles[0],
    [activeStyle, styles],
  );

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Top: XHS-style search-bar input wrapping the dropzone */}
      <div className="px-6 sm:px-10 lg:px-14 pt-10">
        <div
          {...getRootProps()}
          className={`max-w-3xl mx-auto rounded-3xl border bg-white shadow-sm transition-all ${
            isDragActive
              ? "border-red bg-red-tint/40"
              : "border-border hover:border-border-strong"
          }`}
        >
          <input {...getInputProps()} />
          <div className="px-5 pt-4 pb-2 text-sm text-text-muted flex items-center gap-2">
            <span className="flex-1 min-w-0 truncate">
              {photos.length === 0
                ? "Drop photos to start"
                : `${photos.length} photo${photos.length === 1 ? "" : "s"} · drag to reorder`}
            </span>
            {converting > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-red whitespace-nowrap">
                <Loader2 size={12} className="animate-spin" />
                Converting {converting} HEIC…
              </span>
            ) : null}
          </div>
          <div className="px-3 pb-3 flex items-center gap-2">
            <button
              type="button"
              onClick={open}
              className="inline-flex items-center justify-center h-9 w-9 rounded-full bg-surface hover:bg-surface-2 text-text-muted hover:text-text transition-colors focus-red"
              aria-label="Add photos"
            >
              <Plus size={18} />
            </button>
            <span className="inline-flex items-center gap-1.5 text-sm text-text-muted">
              <ImageIcon size={14} />
              {activeStyleObj?.label_en ?? "Style"}
              <span className="font-mono text-[9px] text-ai bg-ai/10 px-1.5 py-0.5 rounded">
                ai
              </span>
            </span>
            <div className="flex-1" />
            <button
              type="button"
              onClick={generate}
              disabled={!canGenerate}
              className="inline-flex items-center justify-center h-9 w-9 rounded-full bg-surface hover:bg-red hover:text-white text-text-muted transition-colors focus-red disabled:opacity-40 disabled:hover:bg-surface disabled:hover:text-text-muted"
              aria-label="Generate"
            >
              {generating ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Search size={18} />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Style tabs row (mimics 推荐/穿搭/美食/...) */}
      <div className="px-6 sm:px-10 lg:px-14 pt-6 pb-2 max-w-3xl mx-auto w-full">
        <div className="flex items-center gap-8 overflow-x-auto">
          {styles.map((s) => {
            const isActive = s.name === activeStyle;
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => setActiveStyle(s.name)}
                className={`relative pb-2 text-base font-medium whitespace-nowrap transition-colors ${
                  isActive ? "text-text" : "text-text-muted hover:text-text"
                }`}
              >
                {s.label_en}
                {isActive ? (
                  <span className="absolute -bottom-px left-1/2 -translate-x-1/2 h-0.5 w-6 bg-red rounded-full" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Photo workspace */}
      <div className="flex-1 px-6 sm:px-10 lg:px-14 py-6">
        {photos.length === 0 ? (
          <EmptyState />
        ) : (
          <PhotoGrid
            photos={photos}
            onNote={updateNote}
            onRemove={removePhoto}
            onReorder={reorder}
          />
        )}

        {error ? (
          <p className="mt-6 max-w-2xl mx-auto text-sm text-red-deep bg-red-tint rounded-md px-4 py-3 flex items-start gap-2 animate-fade">
            <Sparkles size={14} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>

      {/* Floating action buttons (bottom-right) */}
      <div className="fixed bottom-8 right-8 flex flex-col gap-2 z-10">
        <button
          type="button"
          onClick={open}
          className="h-11 w-11 rounded-full bg-white border border-border shadow-sm hover:shadow-md hover:bg-surface transition-all flex items-center justify-center text-text-muted hover:text-text"
          title="Add photos"
        >
          <ImageIcon size={18} />
        </button>
        <button
          type="button"
          onClick={reset}
          className="h-11 w-11 rounded-full bg-white border border-border shadow-sm hover:shadow-md hover:bg-surface transition-all flex items-center justify-center text-text-muted hover:text-text"
          title="Reset"
        >
          <RotateCcw size={18} />
        </button>
      </div>

      {/* Post preview modal */}
      {post ? (
        <PostPreview
          post={post}
          styleName={activeStyle}
          onClose={() => setPost(null)}
          onRegenerate={generate}
        />
      ) : null}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="max-w-3xl mx-auto py-16 text-center animate-fade">
      <p className="text-text-muted text-sm">
        Drag photos into the input above to start.
      </p>
    </div>
  );
}

function PhotoGrid({
  photos,
  onNote,
  onRemove,
  onReorder,
}: {
  photos: Photo[];
  onNote: (id: string, note: string) => void;
  onRemove: (id: string) => void;
  onReorder: (fromIdx: number, toIdx: number) => void;
}) {
  // Simple HTML5 drag-and-drop for reordering. Lightweight, no deps.
  function onDragStart(e: React.DragEvent, idx: number) {
    e.dataTransfer.setData("text/plain", String(idx));
    e.dataTransfer.effectAllowed = "move";
  }
  function onDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }
  function onDrop(e: React.DragEvent, toIdx: number) {
    e.preventDefault();
    const fromIdx = Number(e.dataTransfer.getData("text/plain"));
    if (Number.isFinite(fromIdx) && fromIdx !== toIdx) onReorder(fromIdx, toIdx);
  }

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
      {photos.map((p, idx) => (
        <div
          key={p.id}
          draggable
          onDragStart={(e) => onDragStart(e, idx)}
          onDragOver={onDragOver}
          onDrop={(e) => onDrop(e, idx)}
          className="group relative bg-white rounded-xl border border-border hover:border-border-strong transition-colors overflow-hidden animate-slide"
        >
          {/* Index badge */}
          <div className="absolute top-2 left-2 z-10 inline-flex items-center justify-center h-6 w-6 rounded-full bg-black/55 backdrop-blur text-white text-xs font-medium">
            {idx + 1}
          </div>
          {/* Drag handle */}
          <div className="absolute top-2 right-9 z-10 h-6 w-6 rounded-full bg-black/35 backdrop-blur text-white flex items-center justify-center cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity">
            <GripVertical size={13} />
          </div>
          {/* Remove */}
          <button
            type="button"
            onClick={() => onRemove(p.id)}
            className="absolute top-2 right-2 z-10 h-6 w-6 rounded-full bg-black/55 backdrop-blur text-white flex items-center justify-center hover:bg-red transition-colors"
            aria-label={`Remove photo ${idx + 1}`}
          >
            <X size={13} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.url}
            alt={`Photo ${idx + 1}`}
            className="block w-full aspect-[3/4] object-cover"
            draggable={false}
          />
          <div className="p-2.5">
            <textarea
              value={p.note}
              onChange={(e) => onNote(p.id, e.target.value)}
              placeholder="describe in english (optional)"
              rows={2}
              className="w-full text-xs text-text resize-none bg-bg-2 rounded-md px-2.5 py-2 placeholder:text-text-dim focus:outline-none focus:ring-1 focus:ring-red transition-shadow"
            />
          </div>
        </div>
      ))}
    </div>
  );
}
