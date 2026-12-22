import { useAiInfo } from '../aiProfile';
import type { Lang } from '../i18n';

const S = {
  vi: {
    title: '🤖 Máy học chơi cờ',
    text: 'Mỗi đêm, máy học từ các ván có người chơi đã kết thúc (online, đấu với máy, hai người cùng máy) rồi tự đấu thử với chính nó. Số ván tự đấu không bao giờ vượt số ván có người chơi đã ghi. Bản mới chỉ được dùng khi thắng bản cũ rõ ràng. Ván chơi trên máy được gửi lên máy chủ khi kết thúc: chỉ có các nước đi và kết quả, không có tên.',
    logged: 'Ván người chơi đã ghi',
    self: 'Ván máy tự đấu',
    version: 'Phiên bản máy',
    history: 'Lịch sử phiên bản',
    first: 'bản gốc, chưa học gì',
    at: (logged: number, self: number) => `ở ván người chơi thứ ${logged}, ván tự đấu thứ ${self}`,
    beat: (v: number, pct: string, games: number) => `Được ${pct} số điểm trước bản ${v} (${games} ván)`,
    games: 'học từ ván người chơi',
    random: 'từ một thay đổi ngẫu nhiên',
    trial: (v: number, games: number, pct: string) => `Đang thử bản ${v}: ${games} ván, được ${pct} số điểm.`,
    rejected: (n: number) => `Đã loại ${n} bản thử vì không mạnh hơn rõ ràng.`,
  },
  en: {
    title: '🤖 How the computer learns',
    text: 'Every night the computer studies finished games with a person in them (online, against the computer, two on one device), then plays itself. It never plays itself more often than the logged games of people. A new version is used only when it clearly beats the old one. Games on this device are sent to the server when they end: the moves and the result only, no names.',
    logged: 'Games of people logged',
    self: 'Self-play games',
    version: 'Computer version',
    history: 'Version history',
    first: 'the original, before any learning',
    at: (logged: number, self: number) => `after ${logged} games of people and ${self} against itself`,
    beat: (v: number, pct: string, games: number) => `Scored ${pct} against version ${v} (${games} games)`,
    games: 'learned from games of people',
    random: 'from a random change',
    trial: (v: number, games: number, pct: string) => `On trial, version ${v}: ${games} games, scoring ${pct}.`,
    rejected: (n: number) => `${n} ${n === 1 ? 'suggestion' : 'suggestions'} turned down for not being clearly stronger.`,
  },
};

export function AiCard({ lang }: { lang: Lang }) {
  const t = S[lang];
  const ai = useAiInfo();
  const pct = (x: { points: number; games: number }) => `${Math.round((100 * x.points) / x.games)}%`;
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
      {ai && (
        <>
          <h4 className="ai-history-title">{t.history}</h4>
          <ol className="ai-history">
            {[...ai.upgrades].reverse().map((u) => (
              <li key={u.version}>
                <b>{u.version}</b>
                <span>
                  {t.beat(u.version - 1, pct(u), u.games)}
                  <small>
                    {new Date(u.at).toLocaleDateString(lang)} · {t.at(u.logged, u.selfPlayed)} · {u.source === 'games' ? t.games : t.random}
                  </small>
                </span>
              </li>
            ))}
            <li>
              <b>1</b>
              <span>{t.first}</span>
            </li>
          </ol>
          {(ai.trial || ai.rejected > 0) && (
            <p className="muted small">
              {ai.trial && t.trial(ai.version + 1, ai.trial.games, pct(ai.trial))} {ai.rejected > 0 && t.rejected(ai.rejected)}
            </p>
          )}
        </>
      )}
    </div>
  );
}
