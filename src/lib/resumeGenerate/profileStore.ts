import type { GenerationTemplateId } from "@/lib/resumeGenerate/designs";
import { emptyResumeProfile, type ResumeProfile, type ResumeSelection } from "@/lib/resumeGenerate/profile";

export type GenerateStep = "design" | "details" | "review" | "preview";

export type StoredGenerateSession = {
  id: string;
  step: GenerateStep;
  templateId: GenerationTemplateId | null;
  profile: ResumeProfile;
  selection: ResumeSelection | null;
  updatedAt: number;
};

const DB_NAME = "slb-resume-profile";
const STORE_NAME = "profiles";
const ACTIVE_KEY = "slb:resume-generate:active";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open the profile store"));
  });
}

export function activeGenerateSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function rememberGenerateSessionId(id: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* The profile record can still be saved. */
  }
}

export async function saveGenerateSession(session: StoredGenerateSession): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(session);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Failed to store the profile"));
  });
  rememberGenerateSessionId(session.id);
}

export async function readGenerateSession(id: string): Promise<StoredGenerateSession | null> {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve((request.result as StoredGenerateSession | undefined) || null);
    request.onerror = () => reject(request.error || new Error("Failed to read the profile"));
  });
}

export function emptyGenerateSession(id: string): StoredGenerateSession {
  return {
    id,
    step: "design",
    templateId: null,
    profile: emptyResumeProfile(),
    selection: null,
    updatedAt: Date.now(),
  };
}
