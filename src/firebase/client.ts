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
  const res = await httpsCallable(fb().fns, name)(data);
  return res.data as T;
}

export function errorCode(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/^.*?:\s*/, '').trim() || 'unknown';
}
