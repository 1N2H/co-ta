import { Component, type ReactNode } from 'react';
import { reportCrash } from '../crash';

const RELOADED = 'cota.reloaded';

/** A page left open across an update may ask for a script that no longer exists. */
const isMissingScript = (e: unknown) => /dynamically imported module|Importing a module script|preload|Loading chunk/i.test(String(e));

/** Instead of a blank page: reload once for a missing script, otherwise say so and offer to. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(e: unknown) {
    reportCrash(e, 'render');
    try {
      const last = Number(sessionStorage.getItem(RELOADED) || 0);
      if (isMissingScript(e) && navigator.onLine && Date.now() - last > 60_000) {
        sessionStorage.setItem(RELOADED, String(Date.now()));
        location.reload();
      }
    } catch {
      /* storage unavailable: just show the message */
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="menu crash">
        <h2>Có lỗi xảy ra · Something went wrong</h2>
        <p>Ván đang chơi trên máy đã được lưu. · Your game on this device is saved.</p>
        <button className="primary big" onClick={() => location.reload()}>
          Tải lại · Reload
        </button>
      </div>
    );
  }
}
