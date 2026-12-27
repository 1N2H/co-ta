import { useSyncExternalStore } from 'react';
import { firebaseApp } from '../../firebase/app';
import { call } from '../../firebase/client';
import { isIos, pwa } from '../../pwa';
import type { Lang } from '../i18n';

/**
 * Notifications on this device: your move in a slow game, someone in your room, a challenge.
 * The server sends them (functions/src/push.ts), the service worker shows them.
 */
export type PushState =
  | 'none' /* this browser cannot */
  | 'install' /* iPhone/iPad: only for the app on the home screen */
  | 'denied'
  | 'off'
  | 'busy'
  | 'on'
  | 'failed';

interface Kept {
  uid: string;
  token: string;
  lang: Lang;
  at: number;
}

const KEY = 'cota.push';
const DAY = 86_400_000;

function kept(): Kept | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null') as Kept | null;
  } catch {
    return null;
  }
}

function keep(k: Kept | null) {
  try {
    if (k) localStorage.setItem(KEY, JSON.stringify(k));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}

function look(): PushState {
  const can = import.meta.env.PROD && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!can) return isIos() && !pwa.get().installed ? 'install' : 'none';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && kept() ? 'on' : 'off';
}

let state: PushState = look();
const listeners = new Set<() => void>();
function set(s: PushState) {
  state = s;
  listeners.forEach((l) => l());
}

export const usePush = (): PushState =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
  );

async function deviceToken(): Promise<string> {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg?.active) throw new Error('no-worker');
  const { getMessaging, getToken } = await import('firebase/messaging');
  return getToken(getMessaging(firebaseApp()), { serviceWorkerRegistration: reg });
}

/** Asks for permission (only ever on a click) and signs this device up. */
export async function pushOn(uid: string, lang: Lang) {
  set('busy');
  try {
    if ((await Notification.requestPermission()) !== 'granted') return set(look());
    const token = await deviceToken();
    const { sent } = await call<{ sent?: boolean }>('savePush', { token, lang, on: true, first: true });
    if (!sent) {
      await call('savePush', { token, on: false });
      return set('failed');
    }
    keep({ uid, token, lang, at: Date.now() });
    set('on');
  } catch {
    set('failed');
  }
}

/** This device gets no more. Also before signing out: the next player here is somebody else. */
export async function pushOff() {
  const k = kept();
  keep(null);
  set(look());
  if (k) await call('savePush', { token: k.token, on: false }).catch(() => {});
}

/** On opening the app: the device's address and language as they are now, at most once a day. */
export async function pushRefresh(uid: string, lang: Lang) {
  const k = kept();
  if (!k) return;
  if (k.uid !== uid) return pushOff();
  if (look() !== 'on' || (k.lang === lang && Date.now() - k.at < DAY)) return;
  try {
    const token = await deviceToken();
    await call('savePush', { token, lang, on: true });
    keep({ uid, token, lang, at: Date.now() });
  } catch {
    /* next time */
  }
}
