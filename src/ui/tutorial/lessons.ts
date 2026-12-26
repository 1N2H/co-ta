// The tutorial follows the player's manual (rule book v2) section by section, without the
// box contents and the notation. Each chapter is a main point (a big circle), each lesson
// one idea (a small circle): a short sentence and a picture or animation. Rare cases stay
// in the rules summary and the FAQ. Positions and demo moves are played through the real
// rules engine, so every animation is a legal move.

import type { MoveKind, PieceType } from '../../engine';
import type { Lang } from '../i18n';
import type { Glyph } from '../PieceSvg';

export interface DemoMove {
  from: string; // tile, or "dais:B" for a piece waiting on the dais
  to: string;
  kind?: MoveKind;
  charge?: 0 | 1 | 3;
  /** Pigeon express: destination of the ally that moves after the Pigeon. */
  express?: string;
  /** What an Advisor becomes in the enemy castle. */
  morph?: PieceType;
}

export type Icon = PieceType | 'R';

export interface Lesson {
  id: string;
  title: Record<Lang, string>;
  /** One idea in one to three very short sentences (see MAX_TEXT). */
  text: Record<Lang, string>;
  /**
   * "full" = starting position; otherwise pieces like "rC a1", "gT b9", "rT! c4" (revealed
   * Ranger), "rB dais", "rC dead".
   */
  pieces: 'full' | string[];
  /** Shown after `pieces` instead of a demo move (a sacrifice changes several pieces at once). */
  then?: string[];
  spotlight?: string[];
  /** Show where the piece on this tile (or "dais:B") can go before the demo starts. */
  showMoves?: string;
  /** Step numbers written on tiles, like "a4:3": they show the path of the move. */
  labels?: string[];
  demo?: DemoMove[];
  /** Pieces pictured with their names under the text, in rows. */
  show?: { label?: Record<Lang, string>; icons: Icon[] }[];
  /** "Give these, get those", pictured under the text. */
  trade?: { give: Icon[]; get: Icon[] };
  /** Effect badges pictured under the text. */
  effects?: Glyph[];
  /** Show Red's secret Rangers. */
  secret?: boolean;
  /** Interactive step: the player must make this move. */
  task?: DemoMove & { hint: Record<Lang, string> };
}

export interface Chapter {
  id: string;
  title: Record<Lang, string>;
  /** On the big circle: a piece, or a drawing named after the chapter. */
  icon: Icon | 'welcome' | 'board' | 'pieces' | 'effects' | 'surround' | 'turns' | 'sacrifice' | 'ready';
  lessons: Lesson[];
}

/** Longest text of a lesson, in characters (the author wants the tutorial short). */
export const MAX_TEXT = 150;

const LORDS = ['rL e1', 'gL e10'];
const castle = ['d1', 'e1', 'f1', 'd2', 'e2', 'f2', 'd3', 'e3', 'f3', 'd8', 'e8', 'f8', 'd9', 'e9', 'f9', 'd10', 'e10', 'f10'];
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const banks = FILES.flatMap((f) => [`${f}5`, `${f}6`]);
const rowAndColumn = [...new Set([...FILES.map((f) => `${f}4`), ...Array.from({ length: 10 }, (_, r) => `c${r + 1}`)])];
const heavyLosses = ['rC dead', 'rG dead', 'rH dead', 'rK dead', 'rE dead', 'rS dead'];

export const CHAPTERS: Chapter[] = [
  {
    id: 'welcome',
    icon: 'welcome',
    title: { vi: 'Bắt đầu', en: 'Welcome' },
    lessons: [
      {
        id: 'welcome',
        title: { vi: 'Chào mừng đến với Cờ Ta!', en: 'Welcome to Cota!' },
        text: {
          vi: 'Hai đạo quân: Đỏ (Trịnh) và Xanh (Nguyễn). Bấm hình tròn to để tới một chủ đề, hình tròn nhỏ để tới từng ý.',
          en: 'Two armies: Red (Trịnh) and Green (Nguyễn). Tap a big circle to jump to a topic, a small one for each step.',
        },
        pieces: 'full',
      },
      {
        id: 'goal',
        title: { vi: 'Mục tiêu', en: 'The goal' },
        text: { vi: 'Hạ Chúa của đối phương là thắng.', en: 'Kill the enemy Lord and you win.' },
        pieces: [...LORDS, 'rC e7'],
        demo: [{ from: 'e7', to: 'e10' }],
      },
    ],
  },
  {
    id: 'board',
    icon: 'board',
    title: { vi: 'Bàn cờ', en: 'The board' },
    lessons: [
      {
        id: 'tiles',
        title: { vi: 'Hàng và cột', en: 'Rows and columns' },
        text: { vi: '90 ô tròn: 10 hàng (1–10) và 9 cột (a–i). Cột c gặp hàng 4 ở ô c4.', en: '90 round tiles: 10 rows (1–10) and 9 columns (a–i). Column c meets row 4 at tile c4.' },
        pieces: LORDS,
        spotlight: rowAndColumn,
      },
      {
        id: 'directions',
        title: { vi: 'Đi thẳng và đi chéo', en: 'Orthogonal and diagonal' },
        text: { vi: 'Đi thẳng: theo hàng hoặc cột. Đi chéo: luôn sang ô cùng màu.', en: 'Orthogonal: along a row or a column. Diagonal: always to a tile of the same colour.' },
        pieces: [...LORDS, 'rM b3'],
        demo: [
          { from: 'b3', to: 'd3' },
          { from: 'd3', to: 'f5' },
        ],
      },
      {
        id: 'castle',
        title: { vi: 'Thành', en: 'The castles' },
        text: { vi: 'Khung đỏ và khung xanh là tường thành. 9 ô bên trong là thành của mỗi bên.', en: 'The red and green outlines are the castle walls. The 9 tiles inside are each army’s castle.' },
        pieces: LORDS,
        spotlight: castle,
      },
      {
        id: 'river',
        title: { vi: 'Dòng sông', en: 'The river' },
        text: { vi: 'Dải xanh dương là sông. Một số quân phải theo Luật Sông khi qua đây.', en: 'The blue strip is the river. Some pieces must obey the River Law to cross it.' },
        pieces: LORDS,
        spotlight: banks,
      },
    ],
  },
  {
    id: 'pieces',
    icon: 'pieces',
    title: { vi: 'Các quân cờ', en: 'The pieces' },
    lessons: [
      {
        id: 'range',
        title: { vi: 'Số bước {ít nhất–nhiều nhất}', en: 'Steps {minimum–maximum}' },
        text: { vi: 'Xe {1-7} được đi từ 1 đến 7 bước, tuỳ bạn chọn.', en: 'A Chariot {1-7} may move any number of steps from 1 to 7.' },
        pieces: [...LORDS, 'rC a3'],
        labels: ['b3:1', 'c3:2', 'd3:3', 'e3:4', 'f3:5', 'g3:6', 'h3:7'],
        demo: [{ from: 'a3', to: 'h3' }],
      },
      {
        id: 'common',
        title: { vi: 'Quân thường: Luật Sông', en: 'Common pieces: the River Law' },
        text: { vi: 'Qua sông tốn 2 bước. Nếu chỉ còn 1 bước, vẫn qua được khi ô bên kia trống.', en: 'Crossing the river costs 2 steps. With only 1 step left, they may still cross to an empty tile.' },
        pieces: [...LORDS, 'rC a1'],
        labels: ['a2:1', 'a3:2', 'a4:3', 'a5:4', 'a6:6', 'a7:7'],
        demo: [{ from: 'a1', to: 'a7' }],
        show: [{ icons: ['C', 'H', 'G', 'T'] }],
      },
      {
        id: 'unique',
        title: { vi: 'Quân độc nhất', en: 'Unique pieces' },
        text: { vi: 'Mỗi loại, mỗi bên chỉ có 1 quân. Với chúng, sông như đất thường.', en: 'Each army has only one of these. For them the river is normal ground.' },
        pieces: [...LORDS, 'rM e5'],
        labels: ['e6:1', 'e7:2'],
        demo: [{ from: 'e5', to: 'e7' }],
        show: [{ icons: ['L', 'A', 'M', 'B', 'S', 'E', 'K', 'P'] }],
      },
      {
        id: 'ranks',
        title: { vi: 'Ba cấp bậc', en: 'Three ranks' },
        text: { vi: 'Chỉ huy dày nhất, sĩ quan ở giữa, lính nhỏ nhất.', en: 'Commanders are the thickest, officers come next, soldiers are the smallest.' },
        pieces: 'full',
        show: [
          { label: { vi: 'Chỉ huy', en: 'Commanders' }, icons: ['L', 'A', 'M'] },
          { label: { vi: 'Sĩ quan', en: 'Officers' }, icons: ['S', 'B', 'P', 'E', 'K', 'H', 'G', 'C'] },
          { label: { vi: 'Lính', en: 'Soldiers' }, icons: ['T', 'R'] },
        ],
      },
      {
        id: 'walkers',
        title: { vi: 'Quân đi bộ', en: 'Walkers' },
        text: { vi: 'Hầu hết các quân đi bộ: gặp quân chắn đường là bị cản.', en: 'Most pieces walk: a piece in the way blocks them.' },
        pieces: [...LORDS, 'rC b3', 'rT e3', 'rT b5'],
        showMoves: 'b3',
      },
      {
        id: 'flyers',
        title: { vi: 'Quân bay', en: 'Flyers' },
        text: { vi: 'Quân bay lướt qua quân khác và qua sông. Pháo chỉ bay khi bắn.', en: 'Flyers pass over other pieces and the river. The Gun flies only when it fires.' },
        pieces: [...LORDS, 'rK c5', 'rT c3', 'gT c6'],
        demo: [{ from: 'c5', to: 'c7' }],
        show: [{ icons: ['K', 'P', 'B', 'G'] }],
      },
      {
        id: 'dais',
        title: { vi: 'Quân không tham chiến', en: 'Noncombatants' },
        text: { vi: 'Gián điệp, Quân nhạc và Bồ câu chờ ở ngoài bàn. Thả một quân vào bàn là hết nước đi.', en: 'Spy, Band and Pigeon wait beside the board. Placing one on the board uses your whole move.' },
        pieces: [...LORDS, 'rS dais', 'rB dais', 'rP dais'],
        demo: [{ from: 'dais:B', to: 'c3' }],
      },
    ],
  },
  {
    id: 'effects',
    icon: 'effects',
    title: { vi: 'Từ khoá', en: 'Key words' },
    lessons: [
      {
        id: 'stunned',
        title: { vi: 'Choáng', en: 'Stunned' },
        text: { vi: 'Quân bị choáng chuyển sang màu xám và không đi được.', en: 'A stunned piece turns grey and cannot move.' },
        pieces: [...LORDS, 'rS b7', 'gT c8'],
        effects: ['stun'],
      },
      {
        id: 'tied',
        title: { vi: 'Trói', en: 'Tied' },
        text: { vi: 'Quân bị trói đi được nhưng không ăn được. Lính Đỏ ở đây an toàn.', en: 'A tied piece can move but cannot kill. The red Troop is safe here.' },
        pieces: [...LORDS, 'rS b8', 'gC c7', 'rT f7'],
        showMoves: 'c7',
        effects: ['tied'],
      },
      {
        id: 'collateral',
        title: { vi: 'Nổ lan', en: 'Collateral' },
        text: { vi: 'Pháo và Diều ăn quân thì nổ lan sang ô bên cạnh, cả ta lẫn địch: lính chết, quân khác choáng 1 lượt.', en: 'A kill by a Gun or a Kite also hits tiles nearby, friend or enemy: soldiers die, others are stunned for a turn.' },
        pieces: [...LORDS, 'rG b3', 'rT b5', 'gH b8', 'gT b9', 'gC a9'],
        demo: [{ from: 'b3', to: 'b8', kind: 'fire' }],
      },
      {
        id: 'wall',
        title: { vi: 'Tường chắn nổ lan', en: 'Walls stop it' },
        text: { vi: 'Tường thành chặn nổ lan: Quân sư trong thành không sao.', en: 'Castle walls block collateral: the Advisor inside is safe.' },
        pieces: [...LORDS, 'rG c3', 'rT c5', 'gH c8', 'gT c9', 'gA d9'],
        demo: [{ from: 'c3', to: 'c8', kind: 'fire' }],
      },
      {
        id: 'crossing',
        title: { vi: 'Qua sông đi chéo', en: 'The crossing maneuver' },
        text: { vi: 'Lính và Pháo đi thẳng, nhưng qua sông thì phải đi chéo.', en: 'Troops and Guns move straight, but must cross the river diagonally.' },
        pieces: [...LORDS, 'rT c5'],
        showMoves: 'c5',
        demo: [{ from: 'c5', to: 'd6' }],
        show: [{ icons: ['T', 'G'] }],
      },
    ],
  },
  {
    id: 'surround',
    icon: 'surround',
    title: { vi: 'Vây', en: 'Surround' },
    lessons: [
      {
        id: 'captured',
        title: { vi: 'Cách 1 ô: bắt sống', en: '1 tile away: captured' },
        text: { vi: '4 quân đứng đều 4 phía là vây. Cách 1 ô: quân bị vây đổi sang phe bạn.', en: 'Four pieces evenly around an enemy surround it. At 1 tile it is captured: it joins your army.' },
        pieces: [...LORDS, 'gH e5', 'rT e4', 'rC d5', 'rM f5', 'rC h6'],
        demo: [{ from: 'h6', to: 'e6' }],
      },
      {
        id: 'destroyed',
        title: { vi: 'Cách 2 ô: tiêu diệt', en: '2 tiles away: destroyed' },
        text: { vi: 'Đứng ở 4 góc chéo cũng là vây. Đường ở giữa phải trống.', en: 'The four diagonal corners count too. The lines between must be empty.' },
        pieces: [...LORDS, 'gH e5', 'rT c3', 'rE g3', 'rH c7', 'rC g9'],
        demo: [{ from: 'g9', to: 'g7' }],
      },
      {
        id: 'far',
        title: { vi: 'Cách 3 ô: choáng', en: '3 tiles away: stunned' },
        text: { vi: 'Quân bị choáng cho tới khi vòng vây thay đổi.', en: 'It stays stunned until something in the surround changes.' },
        pieces: [...LORDS, 'gH e5', 'rT e2', 'rC b5', 'rH h5', 'rC i8'],
        demo: [{ from: 'i8', to: 'e8' }],
      },
      {
        id: 'edge',
        title: { vi: 'Ở biên và góc', en: 'Edge and corner' },
        text: { vi: 'Ở biên chỉ cần 3 quân. Ở góc chỉ cần 2 quân.', en: 'On the edge, 3 pieces are enough. In a corner, 2.' },
        pieces: [...LORDS, 'gH a4', 'rT a3', 'rC a5', 'rC g4', 'gG i1', 'rH h1', 'rM i4'],
        demo: [
          { from: 'g4', to: 'b4' },
          { from: 'i4', to: 'i2' },
        ],
      },
      {
        id: 'trap',
        title: { vi: 'Đừng tự đi vào', en: 'Do not walk into one' },
        text: { vi: 'Bước vào vòng vây của địch là dính ngay. App đánh dấu ô đó bằng dấu “!”.', en: 'Step into an enemy surround and it works at once. The app marks that tile with a “!”.' },
        pieces: [...LORDS, 'rM g2', 'gC d4', 'gH f4', 'gE e5', 'gG e3'],
        showMoves: 'g2',
        demo: [{ from: 'g2', to: 'e4' }],
      },
    ],
  },
  {
    id: 'turns',
    icon: 'turns',
    title: { vi: 'Lượt đi', en: 'Turns' },
    lessons: [
      {
        id: 'ply',
        title: { vi: 'Đỏ đi trước', en: 'Red moves first' },
        text: { vi: 'Hai bên lần lượt đi. Một bên đi là một nước, hai nước là một lượt.', en: 'Then the players alternate. One side’s move is a ply; two plies make a turn.' },
        pieces: 'full',
        demo: [
          { from: 'e4', to: 'e5' },
          { from: 'c7', to: 'c6' },
        ],
      },
      {
        id: 'kill',
        title: { vi: 'Đi và ăn quân', en: 'Moving and killing' },
        text: { vi: 'Đi tới ô trống, hoặc tới ô của quân địch để ăn nó và đứng vào chỗ đó.', en: 'Move to an empty tile, or onto an enemy: you kill it and take its place.' },
        pieces: [...LORDS, 'rC a3', 'gH g3'],
        showMoves: 'a3',
        demo: [{ from: 'a3', to: 'g3' }],
      },
      {
        id: 'skip',
        title: { vi: 'Bỏ lượt và hoà', en: 'Skipping and draws' },
        text: { vi: 'Được bỏ lượt, nhưng không quá 2 lần liên tiếp. Cả hai bên cùng bỏ 2 lần liên tiếp là hoà.', en: 'You may skip, but not three times in a row. If both sides skip twice in a row, it is a draw.' },
        pieces: 'full',
      },
    ],
  },
  {
    id: 'lord',
    icon: 'L',
    title: { vi: 'Chúa {1-1}', en: 'Lord {1-1}' },
    lessons: [
      {
        id: 'lord',
        title: { vi: '1 ô, đi thẳng', en: '1 tile, orthogonally' },
        text: { vi: 'Chúa không bao giờ ra khỏi thành. Mất Chúa là thua.', en: 'The Lord never leaves its castle. Lose it and you lose the game.' },
        pieces: ['rL e2', 'gL e10'],
        showMoves: 'e2',
        demo: [{ from: 'e2', to: 'f2' }],
      },
      {
        id: 'swap',
        title: { vi: 'Đổi chỗ với Quân sư', en: 'Swap with the Advisor' },
        text: { vi: 'Đứng cạnh nhau (kể cả chéo) thì đổi chỗ được, nhưng không được đổi 2 lần liên tiếp.', en: 'Side by side, corners included, they may swap places. Not twice in a row.' },
        pieces: ['rL e1', 'rA d2', 'gL e10'],
        demo: [{ from: 'e1', to: 'd2', kind: 'swap' }],
      },
    ],
  },
  {
    id: 'advisor',
    icon: 'A',
    title: { vi: 'Quân sư {1-1}', en: 'Advisor {1-1}' },
    lessons: [
      {
        id: 'advisor',
        title: { vi: '1 ô, đi chéo', en: '1 tile, diagonally' },
        text: { vi: 'Lúc đầu, Quân sư chỉ đi trong thành.', en: 'At first the Advisor stays inside its castle.' },
        pieces: ['rL e1', 'rA d1', 'gL e10'],
        showMoves: 'd1',
        demo: [{ from: 'd1', to: 'e2' }],
      },
      {
        id: 'free',
        title: { vi: 'Khi mất nhiều quân', en: 'After heavy losses' },
        text: { vi: 'Mất 1 Xe, 1 Pháo, 1 Ngựa và 3 quân độc nhất: Quân sư đi được {1-2} và ra khỏi thành.', en: 'With a Chariot, a Gun, a Horse and 3 unique pieces dead, it moves {1-2} and may leave.' },
        pieces: ['rL e1', 'rA f3', 'gL e10', ...heavyLosses],
        showMoves: 'f3',
        demo: [{ from: 'f3', to: 'h5' }],
      },
      {
        id: 'morph',
        title: { vi: 'Hoá thân', en: 'Morphing' },
        text: { vi: 'Vào được thành địch, Quân sư hoá thành quân bất kỳ, trừ Chúa. Ở đây nó thành Xe.', en: 'In the enemy castle it can become any piece but a Lord. Here it becomes a Chariot.' },
        pieces: ['rL e1', 'rA h6', 'gL e10', ...heavyLosses],
        demo: [{ from: 'h6', to: 'f8', morph: 'C' }],
      },
    ],
  },
  {
    id: 'marshall',
    icon: 'M',
    title: { vi: 'Thống chế {1-2}', en: 'Marshall {1-2}' },
    lessons: [
      {
        id: 'marshall',
        title: { vi: '1–2 ô, mọi hướng', en: '1–2 tiles, any direction' },
        text: { vi: 'Đi thẳng hoặc chéo, theo một đường.', en: 'Orthogonally or diagonally, in one line.' },
        pieces: [...LORDS, 'rM e5'],
        showMoves: 'e5',
        demo: [
          { from: 'e5', to: 'g7' },
          { from: 'g7', to: 'g8' },
        ],
      },
    ],
  },
  {
    id: 'band',
    icon: 'B',
    title: { vi: 'Quân nhạc {2-2}', en: 'Band {2-2}' },
    lessons: [
      {
        id: 'band',
        title: { vi: 'Thả vào bàn', en: 'Deploying' },
        text: { vi: 'Thả vào ô trống bất kỳ trong 4 hàng phía nhà bạn.', en: 'Place it on any empty tile of the 4 rows nearest to you.' },
        pieces: [...LORDS, 'rB dais'],
        showMoves: 'dais:B',
        demo: [{ from: 'dais:B', to: 'c4' }],
      },
      {
        id: 'band-fly',
        title: { vi: 'Bay đúng 2 ô', en: 'Flies exactly 2 tiles' },
        text: { vi: 'Tới ô bất kỳ cách nó 2 ô. Quân nhạc không ăn quân.', en: 'To any tile 2 away. The Band never kills.' },
        pieces: [...LORDS, 'rB c4'],
        showMoves: 'c4',
        demo: [{ from: 'c4', to: 'd6' }],
      },
      {
        id: 'morale',
        title: { vi: 'Khí thế', en: 'Morale' },
        text: { vi: 'Quân ta đứng cạnh: tối đa +1 bước. Quân địch đứng cạnh: −1 bước. Diều và Bồ câu không bị ảnh hưởng.', en: 'Allies next to it get +1 maximum step, enemies −1. Kites and Pigeons are not affected.' },
        pieces: [...LORDS, 'rB c5', 'rH b4', 'gC d6'],
        spotlight: ['b4', 'c4', 'd4', 'b5', 'c5', 'd5', 'b6', 'c6', 'd6'],
        effects: ['boost', 'discourage'],
      },
    ],
  },
  {
    id: 'spy',
    icon: 'S',
    title: { vi: 'Gián điệp {2-3}', en: 'Spy {2-3}' },
    lessons: [
      {
        id: 'spy',
        title: { vi: 'Thả vào bàn', en: 'Deploying' },
        text: { vi: 'Thả vào ô trống bất kỳ trong 8 hàng phía nhà bạn.', en: 'Place it on any empty tile of the 8 rows nearest to you.' },
        pieces: [...LORDS, 'rS dais'],
        showMoves: 'dais:S',
        demo: [{ from: 'dais:S', to: 'g7' }],
      },
      {
        id: 'zigzag',
        title: { vi: 'Đi chéo ziczac', en: 'Zigzag' },
        text: { vi: '2–3 bước chéo, phải rẽ ít nhất 1 lần.', en: '2–3 diagonal steps, with at least one turn.' },
        pieces: [...LORDS, 'rS c3'],
        labels: ['d4:1', 'c5:2', 'd6:3'],
        demo: [{ from: 'c3', to: 'd6' }],
      },
      {
        id: 'invisible',
        title: { vi: 'Tàng hình trên đất địch', en: 'Invisible on enemy soil' },
        text: { vi: 'Ở đó chỉ Gián điệp hoặc chỉ huy của địch hạ được nó. Xe này không ăn được.', en: 'There, only the enemy Spy or a commander can kill it. This Chariot cannot.' },
        pieces: [...LORDS, 'rS c7', 'gC c10'],
        showMoves: 'c10',
      },
      {
        id: 'sabotage',
        title: { vi: 'Phá hoại trên đất địch', en: 'Sabotage on enemy soil' },
        text: { vi: 'Quân địch đứng cạnh: sĩ quan bị trói, lính bị choáng.', en: 'Enemies next to it: officers are tied, soldiers are stunned.' },
        pieces: [...LORDS, 'rS c7', 'gC b8', 'gT d7'],
        spotlight: ['b6', 'c6', 'd6', 'b7', 'c7', 'd7', 'b8', 'c8', 'd8'],
        effects: ['tied', 'stun'],
      },
    ],
  },
  {
    id: 'elephant',
    icon: 'E',
    title: { vi: 'Voi', en: 'Elephant' },
    lessons: [
      {
        id: 'elephant',
        title: { vi: 'Hai cách đi', en: 'Two ways to move' },
        text: { vi: 'Chéo 1–3 ô, hoặc 1 ô tiến hay sang ngang.', en: '1–3 tiles diagonally, or 1 tile forward or sideways.' },
        pieces: [...LORDS, 'rE d4'],
        showMoves: 'd4',
        demo: [{ from: 'd4', to: 'g7' }],
      },
      {
        id: 'pierce',
        title: { vi: 'Xuyên phá', en: 'Piercing' },
        text: { vi: 'Hạ tối đa 2 quân trên đường đi, quân cuối phải là địch, và có thể đi tiếp.', en: 'It kills up to 2 pieces on its path, the last one an enemy, and may stop beyond them.' },
        pieces: [...LORDS, 'rE c3', 'gT d4', 'gH e5'],
        demo: [{ from: 'c3', to: 'f6' }],
      },
    ],
  },
  {
    id: 'chariot',
    icon: 'C',
    title: { vi: 'Xe {1-7}', en: 'Chariot {1-7}' },
    lessons: [
      {
        id: 'chariot',
        title: { vi: '1–7 bước, đi thẳng', en: '1–7 steps, orthogonally' },
        text: { vi: 'Theo hàng hoặc cột. Nhớ Luật Sông: qua sông tốn 2 bước.', en: 'Along a row or a column. Remember the River Law: crossing costs 2 steps.' },
        pieces: [...LORDS, 'rC c3', 'gH c8'],
        showMoves: 'c3',
        demo: [{ from: 'c3', to: 'c8' }],
      },
    ],
  },
  {
    id: 'horse',
    icon: 'H',
    title: { vi: 'Ngựa {2-3}', en: 'Horse {2-3}' },
    lessons: [
      {
        id: 'horse',
        title: { vi: '2 bước: chéo, thẳng', en: '2 steps: diagonal, straight' },
        text: { vi: 'Tới góc đối diện của hình chữ nhật 1×2.', en: 'To the far corner of a 1×2 rectangle.' },
        pieces: [...LORDS, 'rH c3'],
        labels: ['d4:1', 'd5:2'],
        demo: [{ from: 'c3', to: 'd5' }],
      },
      {
        id: 'horse3',
        title: { vi: '3 bước: thêm 1 bước chéo', en: '3 steps: one more diagonal' },
        text: { vi: 'Chéo, thẳng, chéo: tới góc đối diện của hình chữ nhật 2×3.', en: 'Diagonal, straight, diagonal: to the far corner of a 2×3 rectangle.' },
        pieces: [...LORDS, 'rH c2'],
        labels: ['d3:1', 'd4:2', 'e5:3'],
        demo: [{ from: 'c2', to: 'e5' }],
      },
      {
        id: 'horse-block',
        title: { vi: 'Ngựa có thể bị cản', en: 'It can be blocked' },
        text: { vi: 'Lính chắn ngay bước chéo đầu tiên, nên Ngựa không sang phải phía trên được.', en: 'The Troop stands on the first diagonal step, so the Horse cannot go up and right.' },
        pieces: [...LORDS, 'rH c3', 'rT d4'],
        showMoves: 'c3',
      },
      {
        id: 'horse-river',
        title: { vi: 'Ngựa và Luật Sông', en: 'Horse and the River Law' },
        text: { vi: 'Ở bờ sông chỉ còn 1 bước: vẫn qua được vì ô bên kia trống.', en: 'Only 1 step left at the river bank: it still crosses, because the tile beyond is empty.' },
        pieces: [...LORDS, 'rH b3'],
        labels: ['c4:1', 'c5:2', 'd6:3'],
        demo: [{ from: 'b3', to: 'd6' }],
      },
    ],
  },
  {
    id: 'kite',
    icon: 'K',
    title: { vi: 'Diều', en: 'Kite' },
    lessons: [
      {
        id: 'kite',
        title: { vi: 'Cần một quân ta thẳng hàng', en: 'It needs an ally in line' },
        text: { vi: 'Quân ta cách Diều 2 ô, nên Diều bay đúng 2 ô theo một trong 7 hướng còn lại.', en: 'The ally is 2 tiles away, so the Kite flies exactly 2 tiles in any of the 7 other directions.' },
        pieces: [...LORDS, 'rK c5', 'rT c3'],
        showMoves: 'c5',
        demo: [{ from: 'c5', to: 'e7' }],
      },
      {
        id: 'kite-kill',
        title: { vi: 'Diều ăn quân', en: 'When it kills' },
        text: { vi: 'Nổ lan sang ô ngay trước và ô ngay sau trên đường bay.', en: 'Collateral hits the tile just before and the tile just after, on its path.' },
        pieces: [...LORDS, 'rK b4', 'rT b1', 'gC b7', 'gT b6', 'gH b8'],
        demo: [{ from: 'b4', to: 'b7' }],
      },
    ],
  },
  {
    id: 'gun',
    icon: 'G',
    title: { vi: 'Pháo', en: 'Gun' },
    lessons: [
      {
        id: 'gun',
        title: { vi: 'Đi thường {1-3}', en: 'Normal move {1-3}' },
        text: { vi: 'Đi thẳng 1–3 bước, không ăn quân được. Qua sông đi chéo.', en: '1–3 steps orthogonally, without killing. It crosses the river diagonally.' },
        pieces: [...LORDS, 'rG c4'],
        showMoves: 'c4',
        demo: [{ from: 'c4', to: 'f4' }],
      },
      {
        id: 'fire',
        title: { vi: 'Bắn {2-9}', en: 'Firing {2-9}' },
        text: { vi: 'Bay thẳng qua đúng 1 quân để ăn quân địch phía sau.', en: 'It flies in a straight line over exactly one piece to kill an enemy behind it.' },
        pieces: [...LORDS, 'rG b3', 'rT b5', 'gH b8'],
        spotlight: ['b3', 'b5', 'b8'],
        demo: [{ from: 'b3', to: 'b8', kind: 'fire' }],
      },
      {
        id: 'shrapnel',
        title: { vi: 'Mảnh đạn', en: 'Shrapnel' },
        text: { vi: 'Phát bắn trúng thêm 3 ô phía trước, như chiếc quạt: lính chết, quân khác choáng.', en: 'The shot also hits the 3 tiles ahead, like a hand fan: soldiers die, others are stunned.' },
        pieces: [...LORDS, 'rG b3', 'rT b5', 'gH b8', 'gC a9', 'gT b9', 'gE c9'],
        spotlight: ['b3', 'b5', 'b8', 'a9', 'b9', 'c9'],
        demo: [{ from: 'b3', to: 'b8', kind: 'fire' }],
      },
    ],
  },
  {
    id: 'pigeon',
    icon: 'P',
    title: { vi: 'Bồ câu {2-?}', en: 'Pigeon {2-?}' },
    lessons: [
      {
        id: 'pigeon',
        title: { vi: 'Thả vào bàn', en: 'Deploying' },
        text: { vi: 'Thả vào ô trống bất kỳ trong 6 hàng phía nhà bạn.', en: 'Place it on any empty tile of the 6 rows nearest to you.' },
        pieces: [...LORDS, 'rP dais'],
        showMoves: 'dais:P',
        demo: [{ from: 'dais:P', to: 'a3' }],
      },
      {
        id: 'pigeon-fly',
        title: { vi: 'Bay tới cạnh quân ta', en: 'Flies to an ally' },
        text: { vi: 'Bay thẳng hoặc chéo qua ít nhất 1 quân, đáp cạnh một quân ta. Bồ câu không ăn quân.', en: 'Straight or diagonally over at least one piece, landing next to an ally. It never kills.' },
        pieces: [...LORDS, 'rP a3', 'gT b3', 'rC d4'],
        demo: [{ from: 'a3', to: 'c3' }],
      },
      {
        id: 'express',
        title: { vi: 'Chuyển phát nhanh', en: 'Express move' },
        text: { vi: 'Quân ta đó được đi ngay quãng đường Bồ câu vừa bay, theo chiều ngược lại.', en: 'That ally may then make the same flight at once, in the opposite direction.' },
        pieces: [...LORDS, 'rP a3', 'gT b3', 'rC d4'],
        demo: [{ from: 'a3', to: 'c3', express: 'b4' }],
      },
    ],
  },
  {
    id: 'sacrifice',
    icon: 'sacrifice',
    title: { vi: 'Hiến tế', en: 'Sacrifice' },
    lessons: [
      {
        id: 'sacrifice',
        title: { vi: 'Khi nào?', en: 'When?' },
        text: { vi: 'Còn Diều hoặc Bồ câu, và tổng số quân sống dưới 10: hiến chúng để gọi quân đã chết trở lại.', en: 'With a Kite or a Pigeon and fewer than 10 pieces alive in all, give them up to bring back the dead.' },
        pieces: [...LORDS, 'rK c2', 'rS g4', 'rT b5', 'gC h8', 'gT d7'],
        spotlight: ['c2'],
        show: [{ icons: ['K', 'P'] }],
      },
      {
        id: 'lives',
        title: { vi: 'Hiến và nhận', en: 'Give and get' },
        text: { vi: 'Lính 1 mạng, sĩ quan 2, chỉ huy 3. Bạn nhận lại ít hơn 1 mạng: hiến 4, được 3.', en: 'Soldier 1 life, officer 2, commander 3. You get back one life less: give 4, get 3.' },
        pieces: [...LORDS, 'rK c2', 'rS g4', 'rT b5', 'gC h8', 'gT d7'],
        then: [...LORDS, 'rM e4', 'rT b5', 'gC h8', 'gT d7'],
        trade: { give: ['K', 'S'], get: ['M'] },
      },
      {
        id: 'choice',
        title: { vi: 'Đối phương chọn trước', en: 'The opponent picks first' },
        text: { vi: 'Đối phương chọn quân nào trở lại, hoặc chọn ô để đặt. Phần còn lại do bạn chọn.', en: 'They choose either which pieces return or which tiles they go to. You choose the rest.' },
        pieces: [...LORDS, 'rT b5', 'gC h8', 'gT d7'],
        then: [...LORDS, 'rM a2', 'rT b5', 'gC h8', 'gT d7'],
      },
    ],
  },
  {
    id: 'troop',
    icon: 'T',
    title: { vi: 'Lính {1-1}', en: 'Troop {1-1}' },
    lessons: [
      {
        id: 'troop',
        title: { vi: '1 ô về phía trước', en: '1 tile forward' },
        text: { vi: 'Lính không đi lùi. Qua sông phải đi chéo.', en: 'Troops never go back. They cross the river diagonally.' },
        pieces: [...LORDS, 'rT c4'],
        showMoves: 'c4',
        demo: [
          { from: 'c4', to: 'c5' },
          { from: 'c5', to: 'b6' },
        ],
      },
      {
        id: 'troop-side',
        title: { vi: 'Trên đất địch', en: 'On enemy soil' },
        text: { vi: 'Sang sông rồi, Lính được đi ngang.', en: 'Once across, a Troop may also move sideways.' },
        pieces: [...LORDS, 'rT b6'],
        showMoves: 'b6',
        demo: [{ from: 'b6', to: 'c6' }],
      },
      {
        id: 'veteran',
        title: { vi: 'Cựu binh', en: 'Veteran' },
        text: { vi: 'Tới hàng cuối của địch, Lính thành cựu binh: từ đó được đi lùi.', en: 'At the enemy’s last row it becomes a veteran: from then on it may move back.' },
        pieces: [...LORDS, 'rT b9'],
        demo: [
          { from: 'b9', to: 'b10' },
          { from: 'b10', to: 'b9' },
        ],
      },
      {
        id: 'hurrah',
        title: { vi: 'HURRAH!! Xung phong', en: 'HURRAH!! Charge' },
        text: { vi: 'Mỗi ván 3 lần: hô to “HURRAH!!” để Lính thêm 1 bước (chấm cam). Hô nhỏ vẫn mất lượt.', en: '3 times a game: shout “HURRAH!!” for 1 extra step (orange dots). A weak shout still uses one up.' },
        pieces: [...LORDS, 'rT c3'],
        showMoves: 'c3',
        demo: [{ from: 'c3', to: 'c5', charge: 1 }],
      },
      {
        id: 'hurrah3',
        title: { vi: 'Hô cả 3 lần', en: 'All three at once' },
        text: { vi: 'Hô 3 tiếng liền để Lính thêm 2 bước. Dùng hết cả 3 lượt xung phong.', en: 'Shout three times in a row for 2 extra steps. It uses all 3 charges.' },
        pieces: [...LORDS, 'rT c2'],
        labels: ['c3:1', 'c4:2', 'c5:3'],
        demo: [{ from: 'c2', to: 'c5', charge: 3 }],
      },
    ],
  },
  {
    id: 'ranger',
    icon: 'R',
    title: { vi: 'Biệt kích {1-1}', en: 'Ranger {1-1}' },
    lessons: [
      {
        id: 'ranger',
        title: { vi: 'Lính bí mật', en: 'A secret Troop' },
        text: { vi: 'Trước ván, bí mật chọn Lính làm Biệt kích: Đỏ 2, Xanh 3. Đối phương không biết là quân nào.', en: 'Before the game, secretly pick your Rangers: Red 2, Green 3. The opponent does not see which.' },
        pieces: 'full',
        spotlight: ['d4', 'f4'],
        secret: true,
        trade: { give: ['T'], get: ['R'] },
      },
      {
        id: 'ranger-move',
        title: { vi: 'Khi lộ diện', en: 'Once revealed' },
        text: { vi: 'Biệt kích đi được cả chéo, và qua sông chỉ tốn 1 bước.', en: 'A Ranger can also move diagonally, and crossing the river costs only 1 step.' },
        pieces: [...LORDS, 'rT! d4'],
        showMoves: 'd4',
        demo: [
          { from: 'd4', to: 'e5' },
          { from: 'e5', to: 'f6' },
        ],
      },
    ],
  },
  {
    id: 'ready',
    icon: 'ready',
    title: { vi: 'Đến lượt bạn', en: 'Your turn' },
    lessons: [
      {
        id: 'try',
        title: { vi: 'Ăn Xe bằng Ngựa', en: 'Kill the Chariot' },
        text: { vi: 'Bấm vào Ngựa, rồi bấm vào Xe của địch.', en: 'Tap your Horse, then tap the enemy Chariot.' },
        pieces: [...LORDS, 'rH e3', 'gC g4'],
        task: { from: 'e3', to: 'g4', hint: { vi: 'Ngựa ở ô e3.', en: 'The Horse is on e3.' } },
      },
      {
        id: 'try-gun',
        title: { vi: 'Bắn Pháo', en: 'Fire the Gun' },
        text: { vi: 'Bay qua đúng 1 quân để ăn Voi của địch.', en: 'Fly over exactly one piece to kill the enemy Elephant.' },
        pieces: [...LORDS, 'rG c3', 'rT c5', 'gE c8', 'gT f3'],
        task: { from: 'c3', to: 'c8', kind: 'fire', hint: { vi: 'Bấm vào Pháo ở c3, rồi bấm vào Voi ở c8.', en: 'Tap the Gun on c3, then the Elephant on c8.' } },
      },
      {
        id: 'try-surround',
        title: { vi: 'Bắt sống Ngựa', en: 'Capture the Horse' },
        text: { vi: 'Ngựa địch còn hở một phía. Đưa Xe vào đó để vây.', en: 'One side of the enemy Horse is still open. Close it with your Chariot.' },
        pieces: [...LORDS, 'gH d5', 'rT d4', 'rM c5', 'rE e5', 'rC h6'],
        task: { from: 'h6', to: 'd6', hint: { vi: 'Đưa Xe từ h6 tới d6.', en: 'Move the Chariot from h6 to d6.' } },
      },
      {
        id: 'done',
        title: { vi: 'Bạn đã sẵn sàng!', en: 'You are ready!' },
        text: {
          vi: 'Vậy là xong phần cơ bản. Mới chơi lần đầu? Hãy chọn chế độ Nhập môn ở menu chính: ít quân hơn, luật đơn giản hơn. Rồi chơi thử với máy hoặc với bạn bè. Bạn có thể xem lại hướng dẫn bất cứ lúc nào trong mục Hướng dẫn.',
          en: 'That’s the basics. New to Cota? Pick Beginner mode in the main menu: fewer pieces, simpler rules. Then try the computer or a friend. You can return to this tutorial any time from Help.',
        },
        pieces: 'full',
      },
    ],
  },
];

/** All lessons in reading order, with their place in the chapters. */
export const LESSONS: (Lesson & { chapter: number; part: number })[] = CHAPTERS.flatMap((c, chapter) => c.lessons.map((l, part) => ({ ...l, chapter, part })));
