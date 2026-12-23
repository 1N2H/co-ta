import { useCallback, useEffect, useState } from 'react';
import { call } from '../../firebase/client';
import type { Crash } from '../../online/crash';
import type { Lang } from '../i18n';

type Fault = Crash & { id: string; count: number; first: number; last: number };

const S = {
  vi: { title: 'Lỗi app gặp phải', hint: 'Chỉ quản trị thấy mục này. App tự gửi, không kèm tên người chơi.', none: 'Không có lỗi nào.', copy: 'Chép tất cả', copied: 'Đã chép!', done: 'Đã xử lý', times: (n: number) => `${n} lần` },
  en: { title: 'Errors in the app', hint: 'Only admins see this. The app sends them by itself, without player names.', none: 'No errors.', copy: 'Copy all', copied: 'Copied!', done: 'Dealt with', times: (n: number) => (n === 1 ? 'once' : `${n} times`) },
};

/** For admins: what went wrong on players' devices, to copy and pass on to whoever fixes it. */
export function ErrorsCard({ lang }: { lang: Lang }) {
  const t = S[lang];
  const [list, setList] = useState<Fault[] | null>(null);
  const [copied, setCopied] = useState(false);
  const load = useCallback(
    () =>
      call<{ errors: Fault[] }>('listErrors', {})
        .then((r) => setList(r.errors))
        .catch(() => {}),
    [],
  );
  useEffect(() => void load(), [load]);
  if (!list) return null;
  const text = list.map((e) => `${e.message}\n${t.times(e.count)}, ${new Date(e.last).toISOString()}, ${e.kind}, ${e.build}\n${e.agent}\n${e.stack}`).join('\n\n');
  return (
    <div className="card errors-card">
      <h3>
        🛠 {t.title} ({list.length})
      </h3>
      <p className="muted small">{t.hint}</p>
      {list.length === 0 && <p className="muted">{t.none}</p>}
      <ul>
        {list.map((e) => (
          <li key={e.id}>
            <span>
              {e.message}
              <small>
                {t.times(e.count)} · {new Date(e.last).toLocaleString(lang)}
              </small>
            </span>
            <button className="small" onClick={() => void call('clearError', { id: e.id }).then(load, load)}>
              {t.done}
            </button>
          </li>
        ))}
      </ul>
      {list.length > 0 && (
        <button
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => {},
            )
          }
        >
          {copied ? t.copied : t.copy}
        </button>
      )}
    </div>
  );
}
