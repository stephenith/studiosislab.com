import { getFirestore, initializeFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { app } from "@/lib/firebaseApp";

export { app } from "@/lib/firebaseApp";

export const storage = getStorage(app);

let _db: ReturnType<typeof getFirestore> | null = null;
function initDb() {
  if (_db) return _db;
  try {
    _db = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      experimentalForceLongPolling: true,
    });
  } catch {
    _db = getFirestore(app);
  }
  return _db;
}
export const db = initDb();
