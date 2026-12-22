import { useEffect, useState, useSyncExternalStore } from 'react';
import { isIos, pwa } from '../pwa';
import type { Lang } from './i18n';

export const usePwa = () => useSyncExternalStore(pwa.subscribe, pwa.get);

const S = {
  vi: {
    install: '📲 Cài ứng dụng',
    iosTitle: 'Cài Cờ Ta lên iPhone/iPad',
    iosSteps: 'Mở trang này bằng Safari, bấm nút Chia sẻ (ô vuông có mũi tên lên), rồi chọn “Thêm vào MH chính”.',
    close: 'Đóng',
    offline: 'Đang ngoại tuyến: vẫn chơi được với máy, 2 người một máy, đố hôm nay và hướng dẫn. Chơi online cần có mạng.',
    update: 'Có phiên bản mới của Cờ Ta.',
    updateNow: 'Cập nhật',
    later: 'Để sau',
  },
  en: {
    install: '📲 Install the app',
    iosTitle: 'Install Cờ Ta on iPhone/iPad',
    iosSteps: 'Open this page in Safari, tap the Share button (square with an up arrow), then “Add to Home Screen”.',
    close: 'Close',
    offline: 'You are offline: play the computer, pass-and-play, the daily puzzle and the tutorial still work. Online play needs a connection.',
    update: 'A new version of Cờ Ta is available.',
    updateNow: 'Update',
    later: 'Later',
  },
};

/** Menu button: the browser's install prompt, or the Add-to-Home-Screen steps on iOS. */
export function InstallButton({ lang }: { lang: Lang }) {
  const st = usePwa();
  const [iosHelp, setIosHelp] = useState(false);
  const t = S[lang];
  if (st.installed) return null;
  if (st.canInstall)
    return (
      <button className="big install-btn" onClick={() => void pwa.install()}>
        {t.install}
      </button>
    );
  if (!isIos()) return null;
  return (
    <>
      <button className="big install-btn" onClick={() => setIosHelp(true)}>
        {t.install}
      </button>
      {iosHelp && (
        <div className="modal-bg" onClick={() => setIosHelp(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{t.iosTitle}</h3>
            <p>{t.iosSteps}</p>
            <button className="primary" onClick={() => setIosHelp(false)}>
              {t.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineNote({ lang }: { lang: Lang }) {
  const st = usePwa();
  return st.online ? null : <p className="offline-note">{S[lang].offline}</p>;
}

/** On the main menu nothing can be lost: switch to a downloaded new version without asking. */
export function useAutoUpdate(onMenu: boolean) {
  const { updateReady } = usePwa();
  useEffect(() => {
    if (!onMenu || !updateReady) return;
    const id = setTimeout(() => pwa.update(), 600);
    return () => clearTimeout(id);
  }, [onMenu, updateReady]);
}

/** Shown on the other screens (a running game waits for the menu) when a new version has been downloaded. */
export function UpdateToast() {
  const st = usePwa();
  const [hidden, setHidden] = useState(false);
  if (!st.updateReady || hidden) return null;
  let lang: Lang = 'vi';
  try {
    lang = JSON.parse(localStorage.getItem('cota.lang') || '"vi"') === 'en' ? 'en' : 'vi';
  } catch {
    /* keep vi */
  }
  const t = S[lang];
  return (
    <div className="update-toast" role="status">
      <span>{t.update}</span>
      <button className="ghost" onClick={() => setHidden(true)}>
        {t.later}
      </button>
      <button className="primary" onClick={() => pwa.update()}>
        {t.updateNow}
      </button>
    </div>
  );
}
