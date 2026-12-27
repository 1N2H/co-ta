/* Cờ Ta service worker. Generated at build time: vite.config.ts fills in the version and the file list. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'cota-' + VERSION;
const scope = self.registration.scope;
const INDEX = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  // Cache the whole app so it opens and plays offline (online play still needs a connection).
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new URL(f, scope).href))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Keep the version before this one: another tab may still be playing on it.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cota-') && k !== CACHE).slice(0, -1).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page asks the waiting worker to take over once the player accepts the update.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
  // A page asks whether it is already made of this version's files (it was just loaded from the network).
  if (event.data && event.data.has) event.ports[0].postMessage(event.data.has.every((f) => FILES.some((x) => new URL(x, scope).href === f)));
});

// A notification from the server (functions/src/push.ts).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data.json().data || {};
  } catch {
    /* not ours */
  }
  if (!data.title) return;
  // Safari takes the permission away from apps that keep a message to themselves: there it always shows.
  const safari = /safari/i.test(navigator.userAgent) && !/chrome|chromium|android/i.test(navigator.userAgent);
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((all) => {
      if (!safari && all.some((c) => c.visibilityState === 'visible' && c.focused)) return; // the app shows it already
      return self.registration.showNotification(data.title, {
        body: data.body,
        tag: data.tag,
        renotify: !!data.tag,
        icon: new URL('icons/icon-192.png', scope).href,
        badge: new URL('icons/badge-96.png', scope).href,
        data: { open: data.open || '' },
      });
    }),
  );
});

// Tapped: go to the game, in the app that is open or in a new one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { open = '' } = event.notification.data || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((all) => {
      const page = all.find((c) => c.url.startsWith(scope));
      if (!page) return self.clients.openWindow(new URL('?open=' + encodeURIComponent(open || 'lobby'), scope).href);
      page.postMessage({ open: open || 'lobby' });
      return page.focus();
    }),
  );
});

/** This version's copy first, then any other. */
const cached = (req) =>
  caches
    .open(CACHE)
    .then((c) => c.match(req, { ignoreVary: true }))
    .then((hit) => hit || caches.match(req, { ignoreVary: true }));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only our own files: Firebase, Google sign-in (/__/auth) and other hosts go straight to the network.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;

  if (req.mode === 'navigate') {
    // Pages: network first so a new version shows at once; the cached app when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(INDEX, copy));
          }
          return res;
        })
        .catch(() => cached(INDEX).then((r) => r || cached(scope)).then((r) => r || Response.error())),
    );
    return;
  }

  // Files (hashed scripts, styles, piece images): cache first.
  event.respondWith(
    cached(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
