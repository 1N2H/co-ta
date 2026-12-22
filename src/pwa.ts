/**
 * Installable app (PWA): registers the service worker, keeps the browser's
 * install prompt for our own "Install" button, and reports when a new version
 * is ready. Small store with subscribe() so React components can follow it.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaState {
  /** The browser offers installation (Chrome, Edge, Android). */
  canInstall: boolean;
  /** Already running as an installed app. */
  installed: boolean;
  /** A new version has been downloaded and waits for the player's go-ahead. */
  updateReady: boolean;
  online: boolean;
}

let deferred: InstallPromptEvent | null = null;
let waiting: ServiceWorker | null = null;
/** Set when the player accepts an update; only then does a change of worker reload the page. */
let updating = false;
/** Another tab already switched to the new version: this page only has to reload. */
let stale = false;
const listeners = new Set<() => void>();

const standalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

let state: PwaState = {
  canInstall: false,
  installed: standalone(),
  updateReady: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
};

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const pwa = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  async install(): Promise<boolean> {
    if (!deferred) return false;
    const e = deferred;
    deferred = null;
    set({ canInstall: false });
    await e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === 'accepted';
  },
  /** Switch to the new version: the page reloads once the new worker is in charge. */
  update() {
    if (stale) return location.reload();
    if (!waiting) return;
    updating = true;
    waiting.postMessage('skip-waiting');
  },
};

/** iPhone/iPad Safari has no install prompt: the player adds the app from the Share menu. */
export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** Is this page already made of the files of that worker's version? (It was loaded after the release.) */
function isCurrent(w: ServiceWorker): Promise<boolean> {
  const files = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[type=module][src], link[rel=stylesheet][href]')].map((e) => ('src' in e ? e.src : e.href));
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => resolve(e.data === true);
    setTimeout(() => resolve(false), 1500);
    w.postMessage({ has: files }, [port2]);
  });
}

export function startPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => set({ installed: true, canInstall: false }));
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));

  // Development and the claude.ai preview run without a service worker.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  if (window.self !== window.top) return;

  // The first install also changes the controller (clients.claim): no reload then.
  let controlled = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const first = !controlled;
    controlled = true;
    if (updating) {
      updating = false;
      location.reload();
      return;
    }
    const now = navigator.serviceWorker.controller;
    if (first || !now) return;
    waiting = null;
    void isCurrent(now).then((ok) => {
      stale = !ok;
      set({ updateReady: !ok });
    });
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => {
        const track = (w: ServiceWorker | null) => {
          if (!w) return;
          const check = () => {
            // Only an update when an older version controls the page (not on first install).
            if (w.state !== 'installed' || !navigator.serviceWorker.controller) return;
            void isCurrent(w).then((ok) => {
              // Already showing the new version (the page was just reloaded): nothing to ask.
              if (ok) return w.postMessage('skip-waiting');
              waiting = w;
              set({ updateReady: true });
            });
          };
          check();
          w.addEventListener('statechange', check);
        };
        track(reg.waiting);
        reg.addEventListener('updatefound', () => track(reg.installing));
        // Look for a new version when the app comes back to the foreground, and every hour.
        const look = () => void reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && look());
        setInterval(look, 3600_000);
      })
      .catch(() => {});
  });
}
