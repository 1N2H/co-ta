import { useAiInfo } from '../aiProfile';
import type { Lang } from '../i18n';

const S = {
  vi: {
    title: '🤖 Máy học chơi cờ',
    text: 'Mỗi đêm, máy học từ các ván có người chơi đã kết thúc (online, đấu với máy, hai người cùng máy) rồi tự đấu thử với chính nó. Số ván tự đấu không bao giờ vượt số ván có người chơi đã ghi. Bản mới chỉ được dùng khi thắng bản cũ rõ ràng. Ván chơi trên máy được gửi lên máy chủ khi kết thúc: chỉ có các nước đi và kết quả, không có tên.',
    logged: 'Ván người chơi đã ghi',
    self: 'Ván máy tự đấu',
    version: 'Phiên bản máy',
  },
  en: {
    title: '🤖 How the computer learns',
    text: 'Every night the computer studies finished games with a person in them (online, against the computer, two on one device), then plays itself. It never plays itself more often than the logged games of people. A new version is used only when it clearly beats the old one. Games on this device are sent to the server when they end: the moves and the result only, no names.',
    logged: 'Games of people logged',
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
