import type { AssetBindings, GameConfig } from "@sgpt/schema";

/**
 * Browser autosave (architecture.md §13): projects live in IndexedDB on this computer only.
 * Every call is wrapped so a blocked or missing IndexedDB never breaks the studio.
 */
export interface StoredProject {
  id: string;
  name: string;
  updatedAt: number;
  config: GameConfig;
  assets: AssetBindings;
  parentId?: string;
}

const DB = "mockd";
const STORE = "projects";
let dbPromise: Promise<IDBDatabase> | null = null;
export let storageAvailable = true;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
  dbPromise.catch(() => {
    storageAvailable = false;
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        // Resolve when the transaction has committed, so a reload right after a save keeps it.
        t.oncomplete = () => resolve(req.result);
        t.onerror = () => reject(t.error ?? req.error);
        t.onabort = () => reject(t.error ?? new Error("Storage write was aborted"));
      }),
  );
}

export async function saveProject(p: StoredProject): Promise<boolean> {
  try {
    await tx("readwrite", (s) => s.put(p));
    return true;
  } catch {
    storageAvailable = false;
    return false;
  }
}

export async function loadProject(id: string): Promise<StoredProject | null> {
  try {
    return (await tx<StoredProject | undefined>("readonly", (s) => s.get(id))) ?? null;
  } catch {
    return null;
  }
}

export async function deleteProject(id: string): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(id));
  } catch {
    /* ignore */
  }
}

export interface RecentEntry {
  id: string;
  name: string;
  updatedAt: number;
}

export async function listProjects(): Promise<RecentEntry[]> {
  try {
    const all = await tx<StoredProject[]>("readonly", (s) => s.getAll());
    return all
      .map((p) => ({ id: p.id, name: p.name, updatedAt: p.updatedAt }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    storageAvailable = false;
    return [];
  }
}

export const newProjectId = () =>
  `p-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
