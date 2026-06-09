"use client";

// Tiny IndexedDB-backed session log. Stores the most recent 10 generated
// posts (each a few MB because of the composed image data URLs) so the
// user can come back to them after a refresh.

const DB_NAME = "xhs-builder";
const STORE = "sessions";
const VERSION = 1;
const MAX_SESSIONS = 10;

export type SessionPost = {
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

export type Session = {
  id: string;
  createdAt: number;
  styleName: string;
  post: SessionPost;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | Promise<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const store = transaction.objectStore(STORE);
    const reqOrPromise = fn(store);
    if (reqOrPromise instanceof IDBRequest) {
      reqOrPromise.onsuccess = () => resolve(reqOrPromise.result as T);
      reqOrPromise.onerror = () => reject(reqOrPromise.error);
    } else {
      reqOrPromise.then(resolve, reject);
    }
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function saveSession(
  styleName: string,
  post: SessionPost,
): Promise<Session> {
  const session: Session = {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    styleName,
    post,
  };
  await tx("readwrite", (store) => store.put(session));
  // Trim to MAX_SESSIONS most recent — drop oldest.
  const all = await listSessions();
  if (all.length > MAX_SESSIONS) {
    const toDelete = all.slice(MAX_SESSIONS);
    await Promise.all(toDelete.map((s) => deleteSession(s.id)));
  }
  return session;
}

export async function listSessions(): Promise<Session[]> {
  const all = await tx<Session[]>("readonly", (store) => store.getAll());
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getSession(id: string): Promise<Session | null> {
  const s = await tx<Session | undefined>("readonly", (store) => store.get(id));
  return s ?? null;
}

export async function deleteSession(id: string): Promise<void> {
  await tx("readwrite", (store) => store.delete(id));
}

export async function clearSessions(): Promise<void> {
  await tx("readwrite", (store) => store.clear());
}
