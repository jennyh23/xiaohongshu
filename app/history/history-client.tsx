"use client";

import { useEffect, useState, useCallback } from "react";
import { Trash2, RotateCw } from "lucide-react";
import {
  listSessions,
  deleteSession,
  clearSessions,
  type Session,
} from "@/lib/history";
import PostPreview from "../post-preview";

export default function HistoryClient() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<Session | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const all = await listSessions();
      setSessions(all);
    } catch (e) {
      console.warn("[history] load failed", e);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function remove(id: string) {
    await deleteSession(id);
    refresh();
  }

  async function clearAll() {
    if (!confirm("Delete all saved sessions? This can't be undone.")) return;
    await clearSessions();
    refresh();
  }

  return (
    <div className="px-6 sm:px-10 lg:px-14 pt-10 pb-16">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">
              Recent sessions
            </h1>
            <p className="mt-1 text-sm text-text-muted">
              The last 10 posts you generated. Click one to reopen.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-surface hover:bg-surface-2 text-sm text-text-muted hover:text-text transition-colors"
              title="Refresh"
            >
              <RotateCw size={14} />
              Refresh
            </button>
            {sessions.length > 0 ? (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-surface hover:bg-red-tint text-sm text-text-muted hover:text-red-deep transition-colors"
                title="Delete all sessions"
              >
                <Trash2 size={14} />
                Clear all
              </button>
            ) : null}
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-text-muted">Loading…</p>
        ) : sessions.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {sessions.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                onOpen={() => setActive(s)}
                onDelete={() => remove(s.id)}
              />
            ))}
          </div>
        )}
      </div>

      {active ? (
        <PostPreview
          post={active.post}
          styleName={active.styleName}
          onClose={() => setActive(null)}
          onRegenerate={() => {
            // Re-running from the history view doesn't have the original
            // photos in memory; bounce the user back to the composer.
            setActive(null);
            window.location.href = "/";
          }}
        />
      ) : null}
    </div>
  );
}

function SessionCard({
  session,
  onOpen,
  onDelete,
}: {
  session: Session;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const thumb =
    session.post.compositions.grid?.[0] ??
    session.post.compositions.carousel[0];
  const when = relativeTime(session.createdAt);
  return (
    <div className="group relative bg-white rounded-xl border border-border hover:border-border-strong transition-colors overflow-hidden">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-left"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumb}
          alt={session.post.title}
          className="block w-full aspect-[3/4] object-cover"
          draggable={false}
        />
        <div className="p-3">
          <p className="text-sm font-medium text-text line-clamp-2 leading-snug">
            {session.post.title}
          </p>
          <p className="mt-1 text-[11px] text-text-dim">
            {session.styleName} · {when}
          </p>
        </div>
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (
            confirm(`Delete "${session.post.title.slice(0, 30)}…"?`)
          ) {
            onDelete();
          }
        }}
        className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/55 backdrop-blur text-white hover:bg-red transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100"
        aria-label="Delete session"
      >
        <Trash2 size={12} />
      </button>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="py-20 text-center">
      <p className="text-sm text-text-muted">
        No saved sessions yet. Generate a post on the Home tab and it&rsquo;ll
        show up here.
      </p>
    </div>
  );
}

function relativeTime(ts: number): string {
  const diffSec = Math.round((Date.now() - ts) / 1000);
  if (diffSec < 60) return "just now";
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}
