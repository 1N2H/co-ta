import { SERVER, hasServer } from './firebase/server';
import { cleanCrash, sameFault } from './online/crash';

// The app reports its own errors (no names), so that faults are found without players having to tell.
const sent = new Set<string>();
const MAX = 5;

export function reportCrash(e: unknown, kind: 'page' | 'promise' | 'render' | 'worker') {
  try {
    if (!hasServer || !navigator.onLine || sent.size >= MAX) return;
    const err = e instanceof Error ? e : null;
    const crash = cleanCrash({
      message: err ? `${err.name}: ${err.message}` : typeof e === 'string' ? e : JSON.stringify(e),
      stack: err?.stack ?? '',
      kind,
      build: document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.split('/').at(-1) ?? '',
      agent: navigator.userAgent,
    });
    if (!crash || sent.has(sameFault(crash))) return;
    sent.add(sameFault(crash));
    void fetch(`${SERVER}/reportError`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(crash), keepalive: true }).catch(() => {});
  } catch {
    /* a report must never cause trouble of its own */
  }
}

export function startCrashReports() {
  window.addEventListener('error', (e) => reportCrash(e.error ?? e.message, 'page'));
  window.addEventListener('unhandledrejection', (e) => reportCrash(e.reason, 'promise'));
}
