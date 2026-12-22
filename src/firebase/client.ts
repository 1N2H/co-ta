// Firebase client services, created on first use so the offline game stays light.
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { firebaseConfig } from './config';

const useEmulators = import.meta.env.VITE_EMULATORS === '1';

export function firebaseApp(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(useEmulators ? { ...firebaseConfig, projectId: 'demo-cota' } : firebaseConfig);
}

let services: { auth: Auth; db: Firestore; fns: Functions } | null = null;

export function fb() {
  if (services) return services;
  const app = firebaseApp();
  const auth = getAuth(app);
  const db = getFirestore(app);
  const fns = getFunctions(app, 'asia-southeast1');
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  }
  services = { auth, db, fns };
  return services;
}

/** Call a Cloud Function; errors carry the server's code (e.g. "illegal", "stale"). */
export async function call<T = unknown>(name: string, data: unknown): Promise<T> {
  const sent = Date.now();
  const res = await httpsCallable(fb().fns, name)(data);
  noteServerTime(sent, Date.now(), (res.data as { at?: unknown } | null)?.at);
  return res.data as T;
}

// Game clocks run on the server's time, and a player's device may be minutes off. Calls that
// answer with the server's time (`at`) tell the difference; the quickest one is the most exact.
let skew = 0;
let bestTrip = Infinity;

export function noteServerTime(sent: number, received: number, at: unknown) {
  const trip = received - sent;
  if (typeof at !== 'number' || trip > bestTrip) return;
  bestTrip = trip;
  skew = (sent + received) / 2 - at;
}

/** Now, by the server's clock. */
export const serverNow = () => Date.now() - skew;

export function errorCode(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/^.*?:\s*/, '').trim() || 'unknown';
}
