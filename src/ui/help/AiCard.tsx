import { useAiInfo } from '../aiProfile';
import type { Lang } from '../i18n';

const S = {
  vi: {
    title: '🤖 Máy học chơi cờ',
    text: 'Mỗi đêm, máy học từ các ván online đã kết thúc rồi tự đấu thử với chính nó. Số ván tự đấu không bao giờ vượt số ván online người thật đã chơi. Bản mới chỉ được dùng khi thắng bản cũ rõ ràng.',
    logged: 'Ván online đã ghi',
    self: 'Ván máy tự đấu',
    version: 'Phiên bản máy',
  },
  en: {
    title: '🤖 How the computer learns',
    text: 'Every night the computer studies the online games that have ended, then plays itself. It never plays itself more often than people have played online. A new version is used only when it clearly beats the old one.',
    logged: 'Online games logged',
    self: 'Self-play games',
    version: 'Computer version',
  },
};

export function AiCard({ lang }: { lang: Lang }) {
  const t = S[lang];
  const ai = useAiInfo();
  return (
    <div className="card">
      <h3>{t.title}</h3>
      <p className="muted small">{t.text}</p>
      {ai && (
        <div className="tiles ai-tiles">
          {([['logged', ai.logged], ['self', ai.selfPlayed], ['version', ai.version]] as const).map(([k, v]) => (
            <div className="tile" key={k}>
              <small>{t[k]}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
