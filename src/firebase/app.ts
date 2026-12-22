import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { firebaseConfig } from './config';

export const useEmulators = import.meta.env.VITE_EMULATORS === '1';

/**
 * The Firebase app alone. Kept apart from client.ts so that analytics, which every visitor
 * loads, does not bring in sign-in and the database (over 500 KB).
 */
export function firebaseApp(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(useEmulators ? { ...firebaseConfig, projectId: 'demo-cota' } : firebaseConfig);
}
