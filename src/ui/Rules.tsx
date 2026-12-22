import type { Lang } from './i18n';
import { PieceSvg, type IconSet } from './PieceSvg';
import type { PieceType } from '../engine';

interface Entry {
  t: PieceType | 'R';
  vi: [string, string];
  en: [string, string];
}

const PIECES: Entry[] = [
  { t: 'L', vi: ['Chúa {1-1}', 'Đi 1 ô ngang/dọc, luôn ở trong thành. Có thể đổi chỗ với Quân sư đứng kề (không được đổi hai lượt liên tiếp, không được đổi khi cả hai quân cùng bị choáng). Mất Chúa là thua — muốn thắng phải hạ Chúa đối phương.'], en: ['Lord {1-1}', 'Moves 1 tile orthogonally inside its castle. May swap with an adjacent Advisor (not on consecutive plies, nor while both are stunned). Losing the Lord loses the game — you must kill the enemy Lord to win.'] },
  { t: 'A', vi: ['Quân sư {1-1}', 'Đi chéo 1 ô trong thành. Khi phe mình đã mất 1 Xe, 1 Pháo, 1 Ngựa và 3 quân trong nhóm Thống chế/Diều/Voi/Gián điệp/Quân nhạc/Bồ câu, Quân sư được đi {1-2} và ra khỏi thành; vào thành địch thì có thể hoá thành bất kỳ quân nào trừ Chúa.'], en: ['Advisor {1-1}', 'Moves 1 tile diagonally inside the castle. Once a Chariot, a Gun, a Horse and 3 of Marshall/Kite/Elephant/Spy/Band/Pigeon are dead, it moves {1-2} and may leave; entering the enemy castle it may morph into any piece but the Lord.'] },
  { t: 'M', vi: ['Thống chế {1-2}', 'Đi 1–2 ô theo đường thẳng, ngang/dọc hoặc chéo.'], en: ['Marshall {1-2}', 'Moves 1–2 tiles in a straight line, orthogonally or diagonally.'] },
  { t: 'C', vi: ['Xe {1-7}', 'Đi ngang/dọc 1–7 bước. Là quân thường: qua sông tốn 2 bước.'], en: ['Chariot {1-7}', 'Moves 1–7 steps orthogonally. Common piece: crossing the river costs 2 steps.'] },
  { t: 'H', vi: ['Ngựa {2-3}', 'Đi theo thứ tự chéo–thẳng–chéo tới đỉnh đối diện của hình chữ nhật 1×2 hoặc 2×3 ô. Bị cản, và phải tuân Luật Sông.'], en: ['Horse {2-3}', 'Moves diagonal–orthogonal–diagonal to the far corner of a 1×2 or 2×3 rectangle. Can be blocked; obeys the River Law.'] },
  { t: 'E', vi: ['Voi', 'Đi chéo {1-3} hoặc 1 ô tiến/ngang. Xuyên phá: hạ tối đa 2 quân trên đường đi (quân cuối phải là quân địch) và có thể dừng ở bất kỳ ô nào sau đó.'], en: ['Elephant', 'Moves {1-3} diagonally, or 1 forward/sideways. Piercing: kills up to 2 pieces on its path (last one an enemy) and may stop anywhere after.'] },
  { t: 'G', vi: ['Pháo', 'Đi thường ngang/dọc {1-3}, không ăn được, qua sông phải đi chéo. Bắn {2-9}: bay qua đúng 1 quân để hạ quân địch; mảnh đạn hình quạt ở 3 ô phía trước điểm rơi (lính chết, quân khác bị choáng).'], en: ['Gun', 'Normal move {1-3} orthogonally, cannot kill, crosses the river diagonally. Fire {2-9}: flies over exactly 1 piece to kill an enemy; a fan of shrapnel hits the 3 tiles beyond (soldiers die, others are stunned).'] },
  { t: 'K', vi: ['Diều', 'Khi có đường nhìn thẳng (ngang/dọc/chéo) tới một quân ta ở khoảng cách d, Diều bay đến ô cách đúng d theo 7 hướng còn lại. Khi hạ quân, ô ngay trước và sau trên đường tấn công bị ảnh hưởng.'], en: ['Kite', 'With a clear line to an ally at distance d, flies exactly d tiles in any of the 7 other directions. When it kills, the tiles just before and after on its path take collateral.'] },
  { t: 'S', vi: ['Gián điệp {2-3}', 'Thả vào 8 hàng phía nhà (tính từ hàng cuối của mình). Đi chéo, đổi hướng sau mỗi bước và phải rẽ ít nhất 1 lần. Chỉ hạ được Gián điệp địch. Chỉ trên đất địch mới tàng hình và phá hoại quân địch đứng kề; đứng cạnh Gián điệp địch thì mất cả hai.'], en: ['Spy {2-3}', 'Deploys on its own lower 8 rows. Moves diagonally, may turn after each step and must turn at least once. Only kills the enemy Spy. Only on enemy soil is it invisible and able to sabotage adjacent enemies; next to an enemy Spy it loses both.'] },
  { t: 'B', vi: ['Quân nhạc {2-2}', 'Thả vào 4 hàng phía nhà. Bay tới ô cách 2. Cổ vũ: quân ta đứng kề +1 bước tối đa, quân địch kề −1.'], en: ['Band {2-2}', 'Deploys on its own lower 4 rows. Flies to a tile 2 away. Morale: adjacent allies get +1 max step, adjacent enemies −1.'] },
  { t: 'P', vi: ['Bồ câu {2-?}', 'Thả vào 6 hàng phía nhà. Bay ngang/dọc/chéo qua ít nhất 1 quân, đáp cạnh một quân ta; quân đó có thể “chuyển phát nhanh” đi đúng quãng đường ấy theo chiều ngược lại.'], en: ['Pigeon {2-?}', 'Deploys on its own lower 6 rows. Flies over at least 1 piece to land next to an ally; that ally may “express” the same flight in the opposite direction.'] },
  { t: 'T', vi: ['Lính {1-1}', 'Đi thẳng 1 ô; sang đất địch thì được đi ngang. Qua sông phải đi chéo. Tới hàng cuối của địch thành cựu binh, được đi lùi. Mỗi bên có 3 lần “HURRAH!!” để Lính thêm bước.'], en: ['Troop {1-1}', 'Moves 1 forward; sideways too on enemy soil. Crosses the river diagonally. On reaching the enemy’s last row it becomes a veteran and may move back. Each side has 3 “HURRAH!!” charges.'] },
  { t: 'R', vi: ['Biệt kích', 'Trước ván, Đỏ bí mật chọn 2 Lính, Xanh chọn 3. Khi lộ diện, Biệt kích đi được cả chéo và không chịu Luật Sông.'], en: ['Ranger', 'Before the game Red secretly picks 2 Troops, Green 3. Once revealed, a Ranger may also move diagonally and ignores the River Law.'] },
];

const GENERAL = {
  vi: [
    'Bàn 9×10 ô tròn; đỏ đi trước. Mỗi lượt của một bên gọi là “nước” (ply).',
    'Luật Sông: quân thường (Xe, Ngựa, Pháo, Lính) qua sông tốn 2 bước; nếu chỉ còn 1 bước, vẫn qua được khi ô đến còn trống.',
    'Choáng: không đi được trong 1 lượt đầy đủ. Trói: đi được nhưng không ăn được.',
    'Vây: 4 quân địch đứng đối xứng quanh một quân, cùng khoảng cách, đường giữa trống: kiểu trên–dưới–trái–phải hoặc kiểu 4 góc chéo. Ở biên chỉ tính kiểu trên–dưới–trái–phải và cần 3 quân (ở góc 2). Cách 1 ô: bị bắt sống; cách 2 ô: bị tiêu diệt; cách 3 ô: bị choáng.',
    'Được phép bỏ lượt, nhưng không quá 2 lần liên tiếp; nếu cả hai bên bỏ lượt hai lần liên tiếp thì hoà.',
    'HURRAH!!: mỗi bên có 3 lượt xung phong. Hô to vào micro để Lính thêm 1 bước (hô 3 lần: thêm 2 bước). Hô không đủ to vẫn mất lượt xung phong.',
    'Hiến tế: khi còn Diều hoặc Bồ câu và tổng số quân còn sống dưới 10, có thể hiến chúng (và quân khác, trừ Chúa) để hồi sinh quân đã chết. Lính 1 mạng, sĩ quan 2, chỉ huy 3; số mạng hồi sinh = số mạng hiến − 1. Đối phương chọn trước: chọn quân được về, hoặc chọn ô (khi đó hai bên luân phiên: đối phương chọn một ô, người hiến đặt một quân).',
  ],
  en: [
    '9×10 board of round tiles; Red moves first. One side’s action is a ply.',
    'River Law: common pieces (Chariot, Horse, Gun, Troop) pay 2 steps to cross; with 1 step left they may still cross onto a vacant tile.',
    'Stunned: cannot move for a full turn. Tied: can move but not kill.',
    'Surround: 4 enemies symmetric around a piece at the same distance with clear lines, either up/down/left/right or on the four diagonal corners. On the edge only the up/down/left/right form counts, with 3 pieces (2 in a corner). At 1 tile it is captured, at 2 destroyed, at 3 stunned.',
    'Skipping is allowed, but not three times in a row; if both sides skip twice in a row the game is drawn.',
    'HURRAH!!: each side has 3 charges. Shout into the microphone to give a soldier +1 step (shout 3 times for +2). A weak shout still spends the charge.',
    'Sacrifice: with a Kite or Pigeon alive and fewer than 10 living pieces in all, offer them (and other pieces, never the Lord) to bring back the dead. Soldier 1 life, officer 2, commander 3; lives back = lives offered − 1. The opponent chooses first: which pieces return, or the tiles (then both take turns: a tile, then a piece on it).',
  ],
};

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
