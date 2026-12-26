import type { Lang } from './i18n';
import { PieceSvg, type IconSet } from './PieceSvg';
import { GENERAL, PIECES } from './rulesText';

export function Rules({ lang, iconSet, onBack }: { lang: Lang; iconSet: IconSet; onBack: () => void }) {
  return (
    <div className="rules">
      <button className="ghost" onClick={onBack}>
        ← {lang === 'vi' ? 'Quay lại' : 'Back'}
      </button>
      <h1>{lang === 'vi' ? 'Luật chơi Cờ Ta (tóm tắt)' : 'Cota rules (summary)'}</h1>
      <ul className="general">
        {GENERAL[lang].map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ul>
      <div className="rule-grid">
        {PIECES.map((p) => {
          const [title, body] = p[lang];
          return (
            <div className="rule-card" key={p.t}>
              <svg viewBox="-0.5 -0.5 1 1" width={56} height={56}>
                <PieceSvg look={{ type: p.t === 'R' ? 'T' : p.t, side: 'red', ranger: p.t === 'R' }} set={iconSet} />
              </svg>
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
