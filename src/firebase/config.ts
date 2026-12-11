// Public Firebase web config (safe to ship in the client; access is controlled by
// Firebase Security Rules, not by keeping these values secret).
export const firebaseConfig = {
  apiKey: 'AIzaSyAjj7pYvStEmVBiTYksRUQIEwvzrNLdKFE',
  authDomain: 'co-ta-65320.firebaseapp.com',
  projectId: 'co-ta-65320',
  storageBucket: 'co-ta-65320.firebasestorage.app',
  messagingSenderId: '516270072536',
  appId: '1:516270072536:web:e0d265997dc7667989edad',
  measurementId: 'G-XBH09MHLBV',
};

/** True when running on the real Firebase Hosting domains (not dev or previews). */
export const onProductionHost = () =>
  typeof location !== 'undefined' && /(^|\.)co-ta-65320\.(web\.app|firebaseapp\.com)$/.test(location.hostname);
