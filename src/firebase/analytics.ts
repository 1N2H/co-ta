import { firebaseConfig, onProductionHost } from './config';

/** Start Firebase Analytics on the production site only; loaded lazily to keep the game bundle small. */
export async function startAnalytics() {
  if (!onProductionHost()) return;
  try {
    const [{ initializeApp }, { getAnalytics, isSupported }] = await Promise.all([
      import('firebase/app'),
      import('firebase/analytics'),
    ]);
    if (!(await isSupported())) return;
    getAnalytics(initializeApp(firebaseConfig));
  } catch {
    // Analytics is optional; never break the game because of it.
  }
}
