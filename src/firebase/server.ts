import { onProductionHost } from './config';

/** Plain web addresses of our Cloud Functions, for requests that need no sign-in and no Firebase scripts. */
export const SERVER = import.meta.env.VITE_EMULATORS === '1' ? 'http://127.0.0.1:5001/demo-cota/asia-southeast1' : 'https://asia-southeast1-co-ta-65320.cloudfunctions.net';
/** False in development and in previews: nothing is sent from there. */
export const hasServer = import.meta.env.VITE_EMULATORS === '1' || (import.meta.env.VITE_ONLINE === '1' && onProductionHost());
