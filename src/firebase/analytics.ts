import { onProductionHost } from './config';

/** Start Firebase Analytics on the production site only; loaded lazily to keep the game bundle small. */
export async function startAnalytics() {
  if (!onProductionHost()) return;
  try {
    const [{ getAnalytics, isSupported }, { firebaseApp }] = await Promise.all([import('firebase/analytics'), import('./client')]);
    if (!(await isSupported())) return;
    getAnalytics(firebaseApp());
  } catch {
    // Analytics is optional; never break the game because of it.
  }
}
