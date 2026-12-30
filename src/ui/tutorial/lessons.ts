// The player's manual (rule book v2), one line per page: the author wants the tutorial to
// follow it exactly. The English text is the manual's own (docs/rule-book.txt, checked by
// lessons.test.ts); a long paragraph is spread over several pages, sentence by sentence.
// Left out: the contents of the box and the prize for a quintuple check. Each chapter is a
// big circle, each page a small one. Positions and demo moves are played through the real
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
  /** A secret Ranger reveals itself. */
  reveal?: boolean;
}

export type Icon = PieceType | 'R';
interface IconGroup {
  label?: Record<Lang, string>;
  icons: Icon[];
}

export interface Lesson {
  id: string;
  /** Only the last page has one: the manual has no titles. */
  title?: Record<Lang, string>;
  /** *Key word* (blue in the manual), **bold**, and a line break between two lines. */
  text: Record<Lang, string>;
  /** The line this one is a sub-point of, when it stands on an earlier page. */
  under?: Record<Lang, string>;
  /**
   * "full" = starting position; otherwise pieces like "rC a1", "gT b9", "rT! c4" (revealed
   * Ranger), "rT? c4" (secret Ranger), "rB dais", "rC dead".
   */
  pieces: 'full' | string[];
  /** No board: only these pieces, big, Green's above and Red's below; or examples of placing a piece. */
  exhibit?: { green: Icon[]; red: Icon[] } | 'placing';
  /** Shown after `pieces` instead of a demo move (a sacrifice changes several pieces at once). */
  then?: string[];
  spotlight?: string[];
  /** Light only the walls, the castles or the river. */
  area?: 'walls' | 'castles' | 'river';
  /** Tiles lit on the last picture. */
  after?: string[];
  /** Show where the piece on this tile (or "dais:B") can go before the demo starts; several pieces take turns. */
  showMoves?: string | string[];
  /** Step numbers written on tiles, like "a4:3": they show the path of the move. */
  labels?: string[];
  demo?: DemoMove[];
  /** A move against the rules, shown and crossed out: the tiles it goes through, and where the cross is drawn. */
  illegal?: { path: string[]; cross: string };
  /** Pieces pictured with their names under the text, in rows. */
  show?: IconGroup[];
  /** "Give these, get those", pictured under the text. */
  trade?: { give: Icon[]; get: Icon[] };
  /** Effect badges pictured under the text. */
  effects?: Glyph[];
  /** On a computer: explain the keys under the text. */
  keys?: true;
  /** Show Red's secret Rangers. */
  secret?: boolean;
}

export interface Chapter {
  id: string;
  title: Record<Lang, string>;
  /** On the big circle: a piece, or a drawing named after the chapter. */
  icon: Icon | 'welcome' | 'board' | 'pieces' | 'effects' | 'surround' | 'turns' | 'sacrifice' | 'notation' | 'points' | 'ready';
  lessons: Lesson[];
}

const LORDS = ['rL e1', 'gL e10'];
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const rowAndColumn = [...new Set([...FILES.map((f) => `${f}4`), ...Array.from({ length: 10 }, (_, r) => `c${r + 1}`)])];
const heavyLosses = ['rC dead', 'rG dead', 'rH dead', 'rK dead', 'rE dead', 'rS dead'];
const WIN_BY = { vi: 'Thắng do', en: 'A win by' };
const LIVES: IconGroup[] = [
  { label: { vi: 'Lính: 1', en: 'Soldiers: 1' }, icons: ['T', 'R'] },
  { label: { vi: 'Sĩ quan: 2', en: 'Officers: 2' }, icons: ['S', 'B', 'P', 'E', 'K', 'H', 'G', 'C'] },
  { label: { vi: 'Chỉ huy: 3', en: 'Commanders: 3' }, icons: ['M', 'A'] },
];

export const CHAPTERS: Chapter[] = [
  {
    id: 'welcome',
    icon: 'welcome',
    title: { vi: 'Chào mừng', en: 'Welcome' },
    lessons: [
      {
        id: 'welcome',
        text: {
          vi: 'Chào mừng đến với Cờ Ta! Bạn đang đọc cuốn hướng dẫn dành cho người chơi.',
          en: 'Welcome to Cota! What you’re reading is the player’s manual.',
        },
        pieces: 'full',
        keys: true,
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
        text: {
          vi: 'Cùng làm quen với bàn cờ nào.\nTrên mép bàn có các ký hiệu 1→10 và a→i, ứng với tổng cộng 90 hình tròn, gọi là *ô*, xếp thành 10 *hàng* và 9 *cột*. Chúng tạo nên 72 ô vuông.',
          en: 'Let’s get to know the board.\nOn its edge, you can find letters 1→10 and a→i, representing a total of 90 circles, also called *tiles*, making up 10 *rows* and 9 *columns*. Together they border 72 squares.',
        },
        pieces: [...LORDS],
        spotlight: rowAndColumn,
      },
      {
        id: 'diagonal',
        text: {
          vi: 'Các ô có màu đen và trắng xen kẽ, nên khi nói một quân đi *chéo* thì nó sang một ô mới cùng màu với ô nó đang đứng.',
          en: 'The tiles’ colors are black and white, alternately arranged in a way so that when we say a piece moves *diagonally*, it’s going to a new tile of the same color as the tile it was standing on.',
        },
        pieces: [...LORDS, 'rM b3', 'gE c10'],
        demo: [{ from: 'b3', to: 'd5' }, { from: 'c10', to: 'f7' }, { from: 'd5', to: 'f3' }],
      },
      {
        id: 'orthogonal',
        text: {
          vi: 'Khi một quân đi *thẳng* (ngang hoặc dọc), nó vẫn ở trong cùng một hàng hoặc một cột.',
          en: 'When a piece moves *orthogonally*, it’s staying in the same row or column.',
        },
        pieces: [...LORDS, 'rM b3', 'gC i10'],
        demo: [{ from: 'b3', to: 'd3' }, { from: 'i10', to: 'i7' }, { from: 'd3', to: 'd5' }, { from: 'i7', to: 'f7' }],
      },
      {
        id: 'walls',
        text: {
          vi: 'Đường viền đỏ và xanh là *tường* (thành) của đạo quân tương ứng.',
          en: 'The red and green outlines are the *walls* (of the castle) of the corresponding armies.',
        },
        pieces: [],
        area: 'walls',
      },
      {
        id: 'castle',
        text: {
          vi: 'Khu vực 9 ô bên trong tường là *thành*.',
          en: 'The area of 9 tiles inside the wall is the *castle* area.',
        },
        pieces: [...LORDS],
        area: 'castles',
      },
      {
        id: 'river',
        text: {
          vi: 'Dải màu xanh dương là *sông*. Địa hình này đặt ra Luật Sông mà một số quân phải tuân theo.',
          en: 'The blue strip is the *river*. This terrain imposes the River Law that some pieces must respect.',
        },
        pieces: [],
        area: 'river',
      },
      {
        id: 'cover',
        text: {
          vi: 'Trong ván, mỗi quân được đặt trên bàn sao cho che kín 1 hình tròn.',
          en: 'During the match, each piece should be placed on the board in a way that fully covers 1 circle.',
        },
        pieces: [],
        exhibit: 'placing',
      },
    ],
  },
  {
    id: 'pieces',
    icon: 'pieces',
    title: { vi: 'Các quân cờ', en: 'The pieces' },
    lessons: [
      {
        id: 'steps',
        text: {
          vi: 'Giờ đến các quân cờ. Mỗi quân có một tầm đi riêng (số *bước*) để di chuyển trên bàn.',
          en: 'Now moving on to the pieces. Every piece has a particular range of movement (*step* count) that allows it to traverse on the board’s terrain.',
        },
        pieces: [...LORDS, 'rC c3', 'rM g3'],
        showMoves: 'c3',
      },
      {
        id: 'range',
        text: {
          vi: 'Ví dụ, Xe có tầm đi {1-7}. Số đầu là số bước ít nhất được đi, số sau là số bước nhiều nhất. Vậy bạn có thể chỉ đi 1, 2 hoặc 3 bước… cho tới 7 bước.',
          en: 'For instance, the Chariot has a range of {1-7}. The first number indicates its minimum number of steps allowed, the second number its maximum. So, you can choose to use only 1, 2 or 3 steps… all the way up to 7.',
        },
        pieces: [...LORDS, 'rC a3'],
        labels: ['b3:1', 'c3:2', 'd3:3', 'e3:4', 'f3:5', 'g3:6', 'h3:7'],
        demo: [{ from: 'a3', to: 'g3' }],
      },
      {
        id: 'unique',
        text: {
          vi: 'Có vài cách phân loại quân cờ. Nếu đếm số quân mỗi loại trong một đạo quân lúc bắt đầu trận, ta có:\nQuân *độc nhất* là loại mà mỗi bên chỉ có 1 quân. Chúng không chịu Luật Sông và coi sông như địa hình bình thường.',
          en: 'There are some ways to classify pieces. If you count how many of each type of piece is within an army when the battle begins, then we have:\n*Unique* pieces are those that each army has only 1. They ignore the River Law altogether and see the river just as normal terrain.',
        },
        pieces: [...LORDS, 'rA d1', 'rM f1', 'rK c1', 'rE g1', 'rB b4', 'rS f6', 'rP h3', 'gA f10', 'gM d10', 'gK g10', 'gE c10', 'gB h7', 'gS i5', 'gP a8'],
      },
      {
        id: 'unique-more',
        text: {
          vi: 'Lưu ý: nếu trong trận, vì lý do nào đó, một bên có thêm một quân độc nhất, thành 2 quân trở lên, thì chúng vẫn được coi là độc nhất.',
          en: 'Note: if during the battle, for some reason, an army has more of a unique piece, elevating their count to 2+, they are still considered unique.',
        },
        pieces: [...LORDS, 'rP b2', 'gP e5', 'rT d4', 'rE d6', 'rM f6', 'rC i4'],
        demo: [{ from: 'i4', to: 'f4' }],
        after: ['b2', 'e5'],
      },
      {
        id: 'common',
        text: {
          vi: 'Quân *thường* là loại có từ 2 quân trở lên, gồm Xe, Ngựa, Pháo và Lính.',
          en: '*Common* pieces are those numbering 2 or more. They include Chariots, Horses, Guns and Troops.',
        },
        pieces: [],
        exhibit: { green: ['C', 'H', 'G', 'T'], red: ['C', 'H', 'G', 'T'] },
      },
      {
        id: 'river-law',
        text: {
          vi: 'Quân thường phải tuân theo *Luật Sông*, như sau:\n**Qua sông tốn 2 bước.**',
          en: 'Common pieces must obey the *River Law*, which states:\n**Crossing the river costs 2 steps.**',
        },
        pieces: [...LORDS, 'rC a1'],
        labels: ['a2:1', 'a3:2', 'a4:3', 'a5:4', 'a6:6', 'a7:7'],
        demo: [{ from: 'a1', to: 'a7' }],
      },
      {
        id: 'river-last',
        text: {
          vi: '**Nếu một quân chỉ còn 1 bước khi tới bờ sông, nó vẫn qua được nếu ô đến đang trống.**',
          en: '**In case a piece has only 1 step left at the river bank, it can cross if the destination tile is vacant.**',
        },
        pieces: [...LORDS, 'rH b3', 'gT h6', 'rT g5'],
        labels: ['c4:1', 'c5:2', 'd6:3'],
        demo: [{ from: 'b3', to: 'd6' }, { from: 'h6', to: 'i5' }],
      },
      {
        id: 'common-one',
        text: {
          vi: 'Lưu ý: nếu trong ván, một loại quân thường chỉ còn 1 quân, nó vẫn là quân thường và vẫn phải theo Luật Sông. Một vài ví dụ về Luật Sông sẽ có ở phần của từng quân.',
          en: 'Note: if during the match, some common pieces are reduced to only 1 in its army, it still counts as common and must follow the River Law. Some examples of the River Law will be shown when we come to individual pieces.',
        },
        pieces: [...LORDS, 'rC c3', 'rC g3', 'gC g8'],
        demo: [{ from: 'g8', to: 'g3' }],
        after: ['c3'],
      },
      {
        id: 'ranks',
        text: {
          vi: 'Một cách phân loại khác:\n*Chỉ huy*: Chúa (viết tắt là **L** trong ký hiệu), Thống chế (**M**) và Quân sư (**A**). Quân chỉ huy dày hơn các cấp thấp hơn; bạn có thể sờ thấy nếu chơi bản Cờ Ta ngoài đời.',
          en: 'Another way to categorize the pieces is:\n*Commanders*: Lord (shortened as **L** in notation), Marshall (**M**) and Advisor (**A**). Commander pieces are thicker than lower ranks; you can feel it with your fingers if you play the physical version of Cota.',
        },
        pieces: [],
        exhibit: { green: ['L', 'M', 'A'], red: ['L', 'M', 'A'] },
      },
      {
        id: 'officers',
        text: {
          vi: '*Sĩ quan*: Gián điệp (**S**), Quân nhạc (**B**), Bồ câu (**P**), Voi (**E**), Diều (**K**), Ngựa (**H**), Pháo (**G**) và Xe (**C**).',
          en: '*Officers*: Spy (**S**), Band (**B**), Pigeon (**P**), Elephant (**E**), Kite (**K**), Horse (**H**), Gun (**G**) and Chariot (**C**).',
        },
        pieces: [],
        exhibit: { green: ['S', 'B', 'P', 'E', 'K', 'H', 'G', 'C'], red: ['S', 'B', 'P', 'E', 'K', 'H', 'G', 'C'] },
      },
      {
        id: 'soldiers',
        text: {
          vi: '*Lính*: Lính thường (**T**) và Biệt kích (**R**) đặc biệt. Quân lính nhỏ hơn các cấp cao hơn và có phần lõm ở cả hai mặt để gắn phù hiệu.',
          en: '*Soldiers*: normal Troop (**T**) and special Ranger (**R**). Soldier pieces are smaller than higher ranks and have hollow parts on both faces to hold the insignia.',
        },
        pieces: [],
        exhibit: { green: ['T', 'T', 'T', 'T', 'R', 'R', 'R'], red: ['T', 'T', 'T', 'T', 'T', 'R', 'R'] },
      },
      {
        id: 'flyers',
        text: {
          vi: 'Hoặc bạn có thể phân biệt các quân theo cách di chuyển:\n*Quân bay* (Diều, Bồ câu, Quân nhạc và nước bắn của Pháo) không bị cản và không bị sông ảnh hưởng.',
          en: 'Or you can differentiate the pieces by their methods of moving:\n*Flyers* (Kite, Pigeon, Band, and Gun’s firing move) can’t be blocked or affected by river.',
        },
        pieces: [...LORDS, 'rK c5', 'rH e3', 'gT c6'],
        demo: [{ from: 'c5', to: 'c7' }],
        show: [{ icons: ['K', 'P', 'B', 'G'] }],
      },
      {
        id: 'walkers',
        text: {
          vi: '*Quân bộ* là tất cả các quân còn lại, di chuyển trên mặt đất và bị cản nếu có vật cản trên đường (đa phần là quân mình).',
          en: '*Walkers* are all the other pieces, which move on foot and will be blocked if there is an obstacle (most of the time, an ally piece) on the way.',
        },
        pieces: [...LORDS, 'rC b3', 'rT e3', 'rT b5'],
        showMoves: 'b3',
        show: [{ icons: ['L', 'M', 'A', 'S', 'E', 'H', 'C', 'G', 'T', 'R'] }],
      },
      {
        id: 'dais',
        text: {
          vi: 'Một cách phân loại ít gặp hơn:\n*Quân không tham chiến* là Gián điệp, Quân nhạc và Bồ câu. Nói chung, chúng không ăn quân được.',
          en: 'A less common classification is:\n*Noncombatants* are Spy, Band, and Pigeon. In general, they can’t kill.',
        },
        pieces: ['rB c4', 'gT c6', 'gH e5', 'rS g3', 'gC g5', 'gT i3', 'rP a2', 'gT a5', 'rT b7', 'gG a7'],
        showMoves: ['c4', 'g3', 'a2'],
        show: [{ icons: ['S', 'B', 'P'] }],
      },
      {
        id: 'deploying',
        text: {
          vi: 'Lúc bắt đầu ván, chúng không ở trên bàn mà ở hậu cứ bên cạnh, chờ tới lượt vào trận. Thả một quân trong số này vào trận là trọn một nước đi, và nước của người chơi kết thúc ngay sau đó.',
          en: 'They aren’t on the board at the start of a game, but on the side dais waiting for their turn to join the fray. The act of deploying any of them on the field is a full move, and the player’s ply will end right afterwards.',
        },
        pieces: [...LORDS, 'rS dais', 'rB dais', 'rP dais'],
        demo: [{ from: 'dais:B', to: 'c3' }],
      },
      {
        id: 'slayers',
        text: {
          vi: '*Quân chiến đấu* là tất cả các quân còn lại.',
          en: '*Slayers* are all other pieces.',
        },
        pieces: 'full',
        show: [{ icons: ['L', 'A', 'M', 'E', 'K', 'H', 'G', 'C', 'T'] }],
      },
    ],
  },
  {
    id: 'effects',
    icon: 'effects',
    title: { vi: 'Từ hay gặp', en: 'Buzzwords' },
    lessons: [
      {
        id: 'stunned',
        text: {
          vi: 'Đây là vài từ bạn sẽ thường gặp khi chơi Cờ Ta:\nTình trạng *choáng* là khi một quân mất hiệu ứng lan toả của nó và hoàn toàn không đi được.',
          en: 'Here are some buzzwords that you may encounter frequently when playing Cota:\nA condition called *stunned* is when a piece loses active aural effects and can’t move at all.',
        },
        pieces: [...LORDS, 'rS b7', 'gT c8', 'rG g3', 'rT g5', 'gE g8', 'gB h9', 'gT i8'],
        demo: [{ from: 'g3', to: 'g8', kind: 'fire' }],
        effects: ['stun', 'boost'],
      },
      {
        id: 'tied',
        text: {
          vi: 'Một tình trạng khác, *trói*, là khi một quân vẫn đi được nhưng không ăn quân được, do bản thân nó vốn vậy hoặc do hiệu ứng của quân khác.',
          en: 'Another condition, *tied*, is used to describe when a piece can still move but can’t kill, due to either its innate limitation or another piece’s effect.',
        },
        pieces: [...LORDS, 'rS b8', 'gC c7', 'rT f7'],
        showMoves: 'c7',
        effects: ['tied'],
      },
      {
        id: 'collateral',
        text: {
          vi: 'Sát thương *nổ lan*, sinh ra khi Pháo hoặc Diều ăn quân, ảnh hưởng tới cả ta lẫn địch, nhưng khác nhau tuỳ cấp bậc. Lính trong vùng ảnh hưởng thì chết, còn chỉ huy và sĩ quan chỉ bị choáng trong 1 lượt đầy đủ (nước kế tiếp và nước sau đó).',
          en: 'The *collateral* damage, generated by the Gun’s and Kite’s killing move, affects both ally and enemy, but differently according to ranks. While soldiers are killed within the area of effect, commanders and officers are only stunned for 1 full turn (the next ply and the ply after that).',
        },
        pieces: [...LORDS, 'rG b3', 'rT b5', 'gH b8', 'gC a9', 'rT b9', 'gT c9', 'rG g3', 'rT g5', 'gG g8', 'rH g9', 'gT h9'],
        demo: [{ from: 'b3', to: 'b8', kind: 'fire' }, { from: 'g3', to: 'g8', kind: 'fire' }],
        effects: ['stun'],
      },
      {
        id: 'wall',
        text: {
          vi: 'Tường thành chặn nổ lan và bảo vệ mọi quân ở phía bên kia tường.',
          en: 'The castle wall blocks collateral and protects any pieces on the other side of the wall.',
        },
        pieces: [...LORDS, 'rK a9', 'rC a7', 'gT b9', 'gH c9', 'gA d9'],
        demo: [{ from: 'a9', to: 'c9' }],
      },
      {
        id: 'crossing',
        text: {
          vi: 'Có *thế qua sông* dành cho Pháo và Lính (cả Biệt kích). Nói chung chúng đi thẳng, nhưng hễ qua sông thì phải đi chéo.',
          en: 'There’s the *crossing maneuver*, which is done by Gun and Troop (and Ranger). In general, they move orthogonally, but whenever crossing the river, they must move diagonally.',
        },
        pieces: [...LORDS, 'rT c5', 'gG g7'],
        showMoves: 'c5',
        demo: [{ from: 'c5', to: 'd6' }, { from: 'g7', to: 'h5' }],
        show: [{ icons: ['G', 'T'] }],
      },
      {
        id: 'crossing-after',
        text: {
          vi: 'Đúng như tên gọi, thế này chỉ bắt buộc khi qua sông. Qua rồi, nếu còn bước, chúng được đi tiếp lên trên nhưng phải đi như bình thường. Các ví dụ minh hoạ nằm ở phần của những quân đó.',
          en: 'As the name implies, this maneuver is enforced only across the river. After crossing, if they have steps left, they can continue going upward but must move like normal. Illustrative examples are in those pieces’ sections.',
        },
        pieces: [...LORDS, 'rG c5'],
        labels: ['d6:2', 'd7:3'],
        demo: [{ from: 'c5', to: 'd7' }],
      },
    ],
  },
  {
    id: 'surround',
    icon: 'surround',
    title: { vi: 'Vây', en: 'Surround' },
    lessons: [
      {
        id: 'surround',
        text: {
          vi: 'Cờ Ta còn có cơ chế *vây*. Nếu một quân bị 4 quân địch bao quanh đối xứng (tạo thành hình vuông, quân bị vây ở chính giữa, đúng giao điểm của 2 đường chéo vuông góc), và cả 4 quân địch đều nhìn thẳng tới nó (không có quân nào chắn trên các đường chéo), thì khoảng cách giữa nó và các quân địch quyết định số phận của nó:',
          en: 'Cota also has a mechanism called *surround*. If a piece is encircled by 4 enemies symmetrically (making a square shape with the surrounded piece in the center, right at the intersection of the 2 perpendicular diagonals), and all 4 enemies have clear line of sight to that piece (i.e. no obstructing pieces sitting on the diagonal lines), then the distance between it and the enemies will dictate its fate:',
        },
        pieces: [...LORDS, 'gH e5', 'rT b2', 'rC h2', 'rM b8', 'rE h8'],
        spotlight: ['b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8', 'h2', 'g3', 'f4', 'd6', 'c7', 'b8'],
      },
      {
        id: 'captured',
        text: {
          vi: '1 ô: nó bị bắt sống, thành quân của phe địch.',
          en: '1 tile: it’s captured, becoming an enemy piece.',
        },
        pieces: [...LORDS, 'gH e5', 'rT e4', 'rC d5', 'rM f5', 'rC h6'],
        demo: [{ from: 'h6', to: 'e6' }],
      },
      {
        id: 'destroyed',
        text: {
          vi: '2 ô: nó bị tiêu diệt và bị loại khỏi bàn, gần giống như bị ăn bình thường.',
          en: '2 tiles: it’s destroyed and removed from the board, somewhat like a normal kill.',
        },
        pieces: [...LORDS, 'gH e5', 'rT c6', 'rC f7', 'rM g4', 'rH b2'],
        demo: [{ from: 'b2', to: 'd3' }],
      },
      {
        id: 'far',
        text: {
          vi: '3 ô: nó bị choáng chừng nào thế cờ chưa thay đổi.',
          en: '3 tiles: it’s stunned as long as there’s no change to the situation.',
        },
        pieces: ['rL e2', 'gL e10', 'gH e5', 'rC d8', 'rE h6', 'rT b4'],
        demo: [{ from: 'e2', to: 'f2' }],
        effects: ['stun'],
      },
      {
        id: 'edge',
        text: {
          vi: 'Khi quân địch ở biên bàn cờ, chỉ cần 3 quân để vây. Tương tự, nếu nó ở góc thì 2 quân là đủ.',
          en: 'When an enemy piece is on the edge of the board, only 3 pieces are needed to surround it. Likewise, if it’s in the corner then 2 pieces will do.',
        },
        pieces: [...LORDS, 'gH a4', 'rT a2', 'rC a6', 'rC g4', 'gG i1', 'rH h1', 'rM i4', 'gE c10'],
        demo: [{ from: 'i4', to: 'i2' }, { from: 'c10', to: 'f7' }, { from: 'g4', to: 'c4' }],
      },
      {
        id: 'trap',
        text: {
          vi: 'Lưu ý: khi một người chơi đi quân của mình vào đúng thế vây có sẵn của đối phương, quân đó chịu ảnh hưởng ngay lập tức. Đừng rơi vào cái bẫy lộ liễu như vậy!',
          en: 'Note: when a player moves their piece right into the opponent’s existing surround formation, that piece is put under the effect right away. Don’t fall into such obvious trap!',
        },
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
        id: 'factions',
        text: {
          vi: 'Cuối cùng, hãy nói về cách bày quân trước khi bắt đầu ván!\nCờ Ta hợp nhất cho 2 người chơi, ở hai phe đối địch Đỏ và Xanh, đại diện cho hai thế lực Trịnh và Nguyễn. Đầu ván, các quân được xếp như trong hình.',
          en: 'Finally, let’s talk about the setup before getting the game started!\nCota is best suitable for 2 players, taking opposing sides of Red and Green, representing the Trịnh and Nguyễn factions. At the beginning of the match, the pieces are arranged as shown in the diagram.',
        },
        pieces: 'full',
      },
      {
        id: 'ply',
        text: {
          vi: 'Đỏ đi trước, rồi hai bên thay phiên nhau đi. Hành động của một bên, Đỏ hoặc Xanh, gọi là một *nước*, và 2 nước của hai bên gộp lại gọi là một *lượt*.',
          en: 'Red moves first, then players alternate moves. Action(s) of a single side, Red or Green, is called a *ply*, and their 2 moves combined is called a *turn*.',
        },
        pieces: 'full',
        demo: [{ from: 'e4', to: 'e5' }, { from: 'c7', to: 'c6' }],
      },
      {
        id: 'skip',
        text: {
          vi: 'Một nước chỉ hợp lệ nếu sau đó có gì thay đổi. Người chơi được phép bỏ nước (nhưng không được 3 lần liên tiếp), và nếu cả hai bên cùng bỏ 2 lượt thì ván cờ hoà.',
          en: 'A ply is only legal if there’s some change after the play. It’s possible for a player to skip ply (but not thrice-in-a-row), and if both opponents skip 2 turns, the game is declared a draw.',
        },
        pieces: ['rS c3', 'rB b3'],
        illegal: { path: ['c3', 'd4', 'e3', 'd2', 'c3'], cross: 'd3' },
        effects: ['boost'],
      },
      {
        id: 'kill',
        text: {
          vi: 'Mỗi loại quân Cờ Ta có cách đi riêng, nhưng đều theo một quy tắc đơn giản:\n**Quân đi tới ô trống, trừ khi ăn quân địch. Khi đó, quân của đối phương bị loại khỏi bàn, và quân tấn công thế vào vị trí đó, không đi thêm nữa.**',
          en: 'Each type of Cota piece has its own method of movement, but they follow the simple rule that says:\n**A piece moves to a vacant tile except when killing an enemy. In that case, the opponent’s piece is removed from the board, and the attacking piece replaces it in that position without moving any further.**',
        },
        pieces: [...LORDS, 'rC a3', 'gH d3'],
        showMoves: 'a3',
        demo: [{ from: 'a3', to: 'd3' }],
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
        text: {
          vi: 'Cách đi của từng quân như sau:\nChúa {1-1}: đi thẳng 1 ô, luôn ở trong thành của mình.',
          en: 'The moves of different pieces are as follows:\nLord {1-1}: moves 1 tile orthogonally, always within its castle.',
        },
        pieces: ['rL e2', 'gL e10'],
        showMoves: 'e2',
        demo: [{ from: 'e2', to: 'f2' }],
      },
      {
        id: 'swap',
        text: {
          vi: 'Nếu Chúa đứng cạnh Quân sư (theo bất kỳ hướng nào), hai quân có thể *đổi chỗ*. Không được dùng nước đổi chỗ liên tiếp, hoặc khi cả hai quân đều bị choáng.',
          en: 'If Lord is next to Advisor (in any direction), they can *swap* positions. This swapping move can’t be used consecutively, or when both pieces are stunned.',
        },
        pieces: ['rL e1', 'rA d2', 'gL e10'],
        demo: [{ from: 'e1', to: 'd2', kind: 'swap' }],
      },
      {
        id: 'goal',
        text: {
          vi: 'Chúa là quân quan trọng nhất trên bàn, mất Chúa là thua. Điều đó cũng có nghĩa là để chính thức thắng ván, bạn phải ra đòn kết liễu: loại Chúa địch khỏi bàn, chứ không chỉ dừng ở chiếu bí.',
          en: 'Lord is the most important piece on the board, losing it equals game over. That also means to officially win a match, you must go for the kill – removing the enemy Lord, not just stop at checkmate.',
        },
        pieces: [...LORDS, 'rC e7'],
        demo: [{ from: 'e7', to: 'e10' }],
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
        text: {
          vi: 'Quân sư {1-1}: đi chéo 1 ô trong thành.',
          en: 'Advisor {1-1}: moves 1 tile diagonally within the castle.',
        },
        pieces: ['rL f1', 'rA d2', 'gL e10'],
        showMoves: 'd2',
        demo: [{ from: 'd2', to: 'e3' }],
      },
      {
        id: 'free',
        text: {
          vi: 'Khi ít nhất 6 quân của người chơi đã chết, gồm 1 Xe, 1 Pháo, 1 Ngựa và 3 trong số: Thống chế, Diều, Voi, Gián điệp, Quân nhạc, Bồ câu, thì Quân sư {1-2} đi được 2 ô và ra khỏi thành.',
          en: 'When at least 6 pieces in the player’s army – a Chariot, a Gun, a Horse and 3 of the following: Marshall, Kite, Elephant, Spy, Band, Pigeon – are dead, Advisor {1-2} can now move 2 tiles and get out of the castle.',
        },
        pieces: ['rL e1', 'rA f3', 'gL e10', ...heavyLosses],
        showMoves: 'f3',
        demo: [{ from: 'f3', to: 'h5' }],
      },
      {
        id: 'morph',
        text: {
          vi: 'Nếu vào được thành địch, Quân sư có thể *hoá thân* thành bất kỳ quân nào, trừ Chúa.',
          en: 'If it enters the enemy castle, then Advisor can *morph* into any piece, except Lord.',
        },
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
        text: {
          vi: 'Thống chế {1-2}: đi thẳng hoặc chéo 1 hoặc 2 ô.',
          en: 'Marshall {1-2}: moves 1 or 2 tiles orthogonally or diagonally.',
        },
        pieces: [...LORDS, 'rM e5'],
        showMoves: 'e5',
        demo: [{ from: 'e5', to: 'g7' }, { from: 'g7', to: 'g8' }],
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
        text: {
          vi: 'Quân nhạc {2-2}: luôn bị trói.',
          en: 'Band {2-2}: is permanently tied.',
        },
        pieces: [...LORDS, 'rB c4', 'gT c6', 'gT a4'],
        showMoves: 'c4',
        effects: ['tied'],
      },
      {
        id: 'band-deploy',
        text: {
          vi: 'Nó được thả từ hậu cứ vào bất kỳ ô trống nào trong 4 hàng dưới cùng, nhìn từ phía người chơi. Với Đỏ là hàng 1 tới 4; với Xanh là 7 tới 10.',
          en: 'It’s deployed from side dais to any vacant tile on the lower 4 rows from the player’s point of view. For Red, they’re rows 1 to 4; for Green, 7 to 10.',
        },
        pieces: [...LORDS, 'rB dais'],
        showMoves: 'dais:B',
        demo: [{ from: 'dais:B', to: 'c4' }],
      },
      {
        id: 'band-fly',
        text: {
          vi: 'Sau đó Quân nhạc bay (không bị cản) tới bất kỳ vị trí nào cách nó 2 ô.',
          en: 'Then Band flies (can’t be blocked) to any position that is 2-tile distant from it.',
        },
        pieces: [...LORDS, 'rB c4', 'rT c5'],
        showMoves: 'c4',
        demo: [{ from: 'c4', to: 'd6' }],
      },
      {
        id: 'morale',
        text: {
          vi: 'Hiệu ứng *khí thế*: mọi quân ta trong phạm vi 1 ô quanh Quân nhạc được +1 vào số bước tối đa; quân địch thì bị -1.',
          en: '*Morale* effect: all ally pieces within Band’s 1-tile radius get +1 to their maximum step limit; and enemy pieces get -1 to theirs.',
        },
        pieces: [...LORDS, 'rB c5', 'rH b4', 'gC d6'],
        spotlight: ['b4', 'c4', 'd4', 'b5', 'c5', 'd5', 'b6', 'c6', 'd6'],
        effects: ['boost', 'discourage'],
      },
      {
        id: 'morale-not',
        text: {
          vi: 'Diều và Bồ câu (kể cả nước chuyển phát nhanh đi kèm) không chịu ảnh hưởng của Quân nhạc.',
          en: 'Kite and Pigeon (including its associated express move) are not affected by Band.',
        },
        pieces: [...LORDS, 'rB c5', 'rK b4', 'rP d4', 'gK d6'],
        spotlight: ['b4', 'c4', 'd4', 'b5', 'c5', 'd5', 'b6', 'c6', 'd6'],
      },
      {
        id: 'morale-tied',
        text: {
          vi: 'Quân địch chỉ có tối đa 1 bước thì không bị giảm xuống 0, nhưng bị trói.',
          en: 'An enemy having only 1 step maximum can’t be reduced to 0, but it is tied.',
        },
        pieces: [...LORDS, 'rB c4', 'gT d5', 'rT d4'],
        showMoves: 'd5',
        effects: ['tied'],
      },
      {
        id: 'bands',
        text: {
          vi: 'Khi 2 Quân nhạc đối địch đứng cạnh nhau, hiệu ứng lan toả của cả hai đều mất.',
          en: 'When 2 opposing Bands are next to each other, both their aural effects are negated.',
        },
        pieces: [...LORDS, 'rB c5', 'gB d5', 'rH b4', 'gC e6'],
        spotlight: ['c5', 'd5'],
      },
      {
        id: 'bands-stunned',
        text: {
          vi: 'Lưu ý: khi 1 trong 2 Quân nhạc đứng cạnh nhau đó bị choáng (và do đó mất hiệu ứng), quân còn lại có hiệu ứng trở lại trong 1 lượt đầy đủ.',
          en: 'Notes: when 1 of the 2 mentioned adjacent Bands is stunned (and thus loses its effect), the other will enjoy a functional aura for 1 full turn.',
        },
        pieces: [...LORDS, 'rG h3', 'rT h5', 'gH h8', 'gB i9', 'rB i10', 'rC h10'],
        demo: [{ from: 'h3', to: 'h8', kind: 'fire' }],
        effects: ['stun', 'boost'],
      },
      {
        id: 'bands-many',
        text: {
          vi: 'Ngược lại, trong vài trường hợp hiếm, khi một quân chịu ảnh hưởng của từ 2 Quân nhạc cùng màu, các hiệu ứng được cộng dồn. Nếu một quân, ví dụ Ngựa, bị 2 Quân nhạc địch làm nản, số bước của nó thành {2;1}, nên nó hoàn toàn không đi được, vì số bước tối đa nhỏ hơn số tối thiểu.',
          en: 'On the other hand, in rare cases when a piece is affected by 2+ Bands of the same color, their effects are cumulative. If a piece –say, Horse– is discouraged by 2 enemy Bands, its step count becomes {2;1} and as a result, it won’t be able to move at all, because the maximum allowed step is smaller than the minimum number.',
        },
        pieces: [...LORDS, 'rB b6', 'rB d6', 'gH c7'],
        effects: ['discourage'],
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
        text: {
          vi: 'Gián điệp {2-3}: luôn bị trói nhưng ăn được Gián điệp địch.',
          en: 'Spy {2-3}: is permanently tied but can kill enemy Spy.',
        },
        pieces: [...LORDS, 'rS c3', 'gS d6'],
        labels: ['d4:1', 'c5:2'],
        demo: [{ from: 'c3', to: 'd6' }],
      },
      {
        id: 'spy-deploy',
        text: {
          vi: 'Nó được thả từ hậu cứ vào bất kỳ ô trống nào trong 8 hàng dưới cùng, nhìn từ phía người chơi.',
          en: 'It’s deployed from side dais to any vacant tile on the lower 8 rows from the player’s point of view.',
        },
        pieces: [...LORDS, 'rS dais'],
        showMoves: 'dais:S',
        demo: [{ from: 'dais:S', to: 'g7' }],
      },
      {
        id: 'zigzag',
        text: {
          vi: 'Sau đó nó đi chéo và là quân duy nhất được đổi hướng sau mỗi bước. Trong một nước, Gián điệp phải rẽ 90° ít nhất một lần, như hình ziczac.',
          en: 'Then it moves diagonally and is the only piece that can change direction after each step. During the move, Spy must make at least one 90° turn, like a zigzag.',
        },
        pieces: [...LORDS, 'rS c3'],
        labels: ['d4:1', 'c5:2', 'd6:3'],
        demo: [{ from: 'c3', to: 'd6' }],
      },
      {
        id: 'invisible',
        text: {
          vi: 'Hiệu ứng *tàng hình*: khi ở trên đất địch (và không bị choáng), nó không bị vây và chỉ có Gián điệp hoặc chỉ huy của đối phương mới hạ được nó.',
          en: '*Invisibility* effect: when on enemy soil (and not stunned), it can’t be surrounded and can only be killed by an opponent’s Spy or commander.',
        },
        pieces: [...LORDS, 'rS c7', 'gC c10'],
        showMoves: 'c10',
      },
      {
        id: 'sabotage',
        text: {
          vi: 'Hiệu ứng *phá hoại*: trong phạm vi 1 ô quanh nó, sĩ quan địch bị trói và lính địch bị choáng.',
          en: '*Sabotage* effect: within its 1-tile radius, enemy officers are tied and enemy troops are stunned.',
        },
        pieces: [...LORDS, 'rS c7', 'gC b8', 'gT d7'],
        spotlight: ['b6', 'c6', 'd6', 'b7', 'c7', 'd7', 'b8', 'c8', 'd8'],
        effects: ['tied', 'stun'],
      },
      {
        id: 'spies',
        text: {
          vi: 'Khi 2 Gián điệp đối địch đứng cạnh nhau, hiệu ứng của cả hai đều mất.',
          en: 'When 2 opposing Spies are next to each other, both their effects are negated.',
        },
        pieces: [...LORDS, 'rS c7', 'gS d7', 'gC b8'],
        spotlight: ['c7', 'd7'],
      },
      {
        id: 'spy-circle',
        text: {
          vi: 'Lưu ý: Gián điệp được Quân nhạc cổ vũ có tầm đi mới {2-4}, nhưng không được dùng 4 bước để đi một vòng rồi về lại vị trí cũ, vì như vậy là không hợp lệ.',
          en: 'Note: A band-buffed Spy, having its new range of {2-4}, can’t move in a circle using its 4 steps and return to its original position, because that’s illegal.',
        },
        pieces: [...LORDS, 'rS c3', 'rB b3'],
        showMoves: 'c3',
        effects: ['boost'],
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
        text: {
          vi: 'Voi: có 2 kiểu bước. Nó đi chéo {1-3} ô, hoặc {1-1} ô về phía trước hay sang hai bên.',
          en: 'Elephant: has 2 sets of steps. It can move {1-3} tiles diagonally, or {1-1} forward or to the sides.',
        },
        pieces: [...LORDS, 'rE d4'],
        showMoves: 'd4',
        demo: [{ from: 'd4', to: 'g7' }],
      },
      {
        id: 'pierce',
        text: {
          vi: 'Khả năng *xuyên phá*: Voi hạ được tối đa 2 quân trên đường đi, miễn là quân cuối cùng là quân địch.',
          en: '*Piercing* ability: Elephant can kill a maximum of 2 pieces on its path, provided that the last piece is an enemy.',
        },
        pieces: [...LORDS, 'rE c3', 'gT d4', 'gH e5'],
        demo: [{ from: 'c3', to: 'e5' }],
      },
      {
        id: 'pierce-stop',
        text: {
          vi: 'Ngoài ra, nó có thể dừng ở bất kỳ đâu trên đường đi, tức là không phải đứng ở ô của quân mà nó hạ.',
          en: 'Also, it can stop anywhere on its path, i.e. doesn’t have to stay on the tile it kills.',
        },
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
        text: {
          vi: 'Xe {1-7}: đi thẳng 1-7 bước.',
          en: 'Chariot {1-7}: moves orthogonally 1-7 steps.',
        },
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
        text: {
          vi: 'Ngựa {2-3}: đi 2 hoặc 3 ô tới đỉnh đối diện của hình chữ nhật cỡ 1x2 hoặc 2x3 (hoặc 2x4 khi được Quân nhạc cổ vũ) **ô vuông**.',
          en: 'Horse {2-3}: moves 2 or 3 tiles to the opposite vertex tile of rectangles with sizes 1x2 or 2x3 (or 2x4 when Band-buffed) **squares**.',
        },
        pieces: [...LORDS, 'rH b1'],
        showMoves: 'b1',
        demo: [{ from: 'b1', to: 'c3' }, { from: 'c3', to: 'e6' }],
      },
      {
        id: 'dodo',
        text: {
          vi: 'Thứ tự các bước phải theo kiểu chéo – thẳng – chéo (– thẳng), hướng về đích.',
          en: 'The moving sequence must follow the DODO order: diagonal – orthogonal – diagonal (– orthogonal), toward the destination.',
        },
        pieces: [...LORDS, 'rH c2'],
        labels: ['d3:1', 'd4:2', 'e5:3'],
        demo: [{ from: 'c2', to: 'e5' }],
      },
      {
        id: 'horse-block',
        text: {
          vi: 'Lưu ý: nhớ rằng Ngựa có thể bị cản, và phải tuân theo Luật Sông!',
          en: 'Note: remember, Horse can be blocked, and it must obey the River Law!',
        },
        pieces: [...LORDS, 'rH c3', 'rT d4'],
        showMoves: 'c3',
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
        text: {
          vi: 'Diều {?-?}: khi Diều nhìn thẳng (ngang, dọc hoặc chéo) tới một quân ta (‘quân điều khiển’, không đang bị choáng) ở khoảng cách bất kỳ, nó bay được tới một ô ở 7 hướng còn lại, miễn là khoảng cách (số ô) từ Diều tới đích bằng khoảng cách từ Diều tới quân điều khiển.',
          en: 'Kite {?-?}: whenever Kite has clear orthogonal or diagonal line of sight to an ally piece (the ‘controller’, which must not be stunned) of any distance, it can fly to another tile in the 7 remaining directions, provided that the distance (number of tiles) from Kite to its target equals to that from Kite to controller.',
        },
        pieces: [...LORDS, 'rK c5', 'rT c3'],
        showMoves: 'c5',
        demo: [{ from: 'c5', to: 'e7' }],
      },
      {
        id: 'kite-kill',
        text: {
          vi: '*Nổ lan*: khi Diều ăn quân, mọi quân, ta hay địch, ở 1 ô phía trước và 1 ô phía sau trên đường tấn công đều bị ảnh hưởng (lính chết, chỉ huy và sĩ quan bị choáng) nếu không có tường chắn.',
          en: '*Collateral*: when Kite kills, all pieces – ally or enemy, 1-tile forward and 1-tile backward on its path of attack are affected (soldiers killed, commanders and officers stunned) if not wall-blocked.',
        },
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
        text: {
          vi: 'Pháo: có 2 kiểu đi, đều đi thẳng. Bình thường, nó đi {1-3} bước, không ăn quân được, và phải dùng thế qua sông khi sang sông.',
          en: 'Gun: has 2 types of moves, both orthogonal. Normally, it goes {1-3} steps without the ability to kill, and must use the crossing maneuver when passing the river.',
        },
        pieces: [...LORDS, 'rG c4'],
        showMoves: 'c4',
        demo: [{ from: 'c4', to: 'f4' }],
      },
      {
        id: 'fire',
        text: {
          vi: 'Nước bắn {2-9} là bay qua **đúng một** quân trên đường tấn công và hạ một quân địch.',
          en: 'The firing move {2-9} is done by flying over **a single** piece along the path of attacking and killing an enemy piece.',
        },
        pieces: [...LORDS, 'rG b3', 'rT b5', 'gH b8'],
        spotlight: ['b3', 'b5', 'b8'],
        demo: [{ from: 'b3', to: 'b8', kind: 'fire' }],
      },
      {
        id: 'shrapnel',
        text: {
          vi: '*Nổ lan*: khi Pháo bắn, mọi quân ở 3 ô sau đều bị ảnh hưởng: 1 ô phía trước trên đường tấn công và 2 ô kề bên ô đó.',
          en: '*Collateral*: when Gun fires, all pieces on the 3 tiles: 1 forward on its path of attack and 2 tiles adjacent to it are affected.',
        },
        pieces: [...LORDS, 'rG b3', 'rT b5', 'gH b8', 'gC a9', 'gT b9', 'gE c9'],
        spotlight: ['a9', 'b9', 'c9'],
        demo: [{ from: 'b3', to: 'b8', kind: 'fire' }],
      },
      {
        id: 'fan',
        text: {
          vi: 'Nói cách khác, Pháo tạo ra một ‘vùng mảnh đạn’ hình quạt giấy, tức hình quạt 90° của vòng tròn bán kính 1 ô tại chỗ nó rơi xuống, nếu không bị tường chắn.',
          en: 'In other words, the Gun creates a ‘shrapnel zone’ the shape of a hand fan, or a 90° sector of a 1-tile radius circle where it lands, if that’s not blocked by wall.',
        },
        pieces: [...LORDS, 'rG h3', 'rT h5', 'gH h8', 'gT g9', 'gT h9', 'gT i9'],
        spotlight: ['h8', 'g9', 'h9', 'i9'],
        demo: [{ from: 'h3', to: 'h8', kind: 'fire' }],
      },
      {
        id: 'gun-boost',
        text: {
          vi: 'Khi được Quân nhạc cổ vũ, tầm đi thường của nó là {1-4} và nó bắn được theo đường chéo.',
          en: 'When boosted by Band, its normal move range is {1-4} and it can fire diagonally.',
        },
        pieces: [...LORDS, 'rG b3', 'rB a3', 'rT d5', 'gH f7'],
        showMoves: 'b3',
        demo: [{ from: 'b3', to: 'f7', kind: 'fire' }],
        effects: ['boost'],
      },
      {
        id: 'gun-river',
        text: {
          vi: 'Lưu ý: nước bắn của Pháo là nước bay nên hoàn toàn không bị sông ảnh hưởng.',
          en: 'Note: Gun’s firing move is of flying nature and thus isn’t affected by the river at all.',
        },
        pieces: [...LORDS, 'rG h4', 'gT h6', 'gC h9'],
        demo: [{ from: 'h4', to: 'h9', kind: 'fire' }],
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
        text: {
          vi: 'Bồ câu {2-?}: luôn bị trói. Nó được thả từ hậu cứ vào bất kỳ ô trống nào trong 6 hàng dưới cùng, nhìn từ phía người chơi.',
          en: 'Pigeon {2-?}: is permanently tied. It’s deployed from side dais to any vacant tile on the lower 6 rows from the player’s PoV.',
        },
        pieces: [...LORDS, 'rP dais'],
        showMoves: 'dais:P',
        demo: [{ from: 'dais:P', to: 'a3' }],
      },
      {
        id: 'pigeon-fly',
        text: {
          vi: 'Sau đó Bồ câu bay (không bị cản) xa bao nhiêu cũng được, thẳng hoặc chéo, qua ít nhất 1 quân, để đáp xuống cạnh một quân ta.',
          en: 'Then Pigeon flies (can’t be blocked) any distance orthogonally or diagonally over at least 1 piece, to land next to an ally.',
        },
        pieces: [...LORDS, 'rP a3', 'gT b3', 'rC d4'],
        demo: [{ from: 'a3', to: 'c3' }],
      },
      {
        id: 'express',
        text: {
          vi: 'Quân đó được đi ngay trong nước đó, với điều kiện nước *chuyển phát nhanh* phải giống hệt nước của Bồ câu nhưng theo chiều ngược lại.',
          en: 'That piece can move right within that ply on the condition that the *express* move must be identical to Pigeon’s one but in the opposite direction.',
        },
        pieces: [...LORDS, 'rP a3', 'gT b3', 'rC d4'],
        demo: [{ from: 'a3', to: 'c3', express: 'b4' }],
      },
      {
        id: 'express-block',
        text: {
          vi: 'Quân đó phải giữ cách di chuyển của mình, tức là quân không biết bay vẫn có thể bị cản, và khi đó không chuyển phát nhanh được.',
          en: 'That piece must keep its method of moving, i.e. pieces that don’t fly can still be blocked and therefore can’t express at all.',
        },
        pieces: [...LORDS, 'rP a3', 'gT b3', 'rC f4', 'rT c4'],
        demo: [{ from: 'a3', to: 'e3' }],
      },
      {
        id: 'express-limits',
        text: {
          vi: 'Nói cách khác, Bồ câu giúp vượt qua giới hạn về **hướng đi**, **số bước** và **địa hình**, nhưng quân kia vẫn phải theo luật và hiệu ứng riêng của nó.',
          en: 'In other words, Pigeon helps bypass the **directional**, **step** and **terrain** limitation, but the other piece must observe its own, unique rule/effect.',
        },
        pieces: [...LORDS, 'rP b8', 'gC b5', 'rT c2'],
        demo: [{ from: 'b8', to: 'b2', express: 'c8' }],
      },
      {
        id: 'express-castle',
        text: {
          vi: 'Ví dụ, Quân sư khi còn bị giữ trong thành thì không thể chuyển phát nhanh ra ngoài.',
          en: 'For example, Advisor which is still restrained within the castle can’t express outside.',
        },
        pieces: [...LORDS, 'rP a4', 'rT b3', 'rA d2'],
        demo: [{ from: 'a4', to: 'c2' }],
      },
      {
        id: 'express-gun',
        text: {
          vi: 'Lưu ý: Pháo khi chuyển phát nhanh có thể thực hiện nước bắn, bay qua 1 quân để ăn, nếu mục tiêu nằm đúng ở đích của nước chuyển phát nhanh.',
          en: 'Note: an expressing Gun can execute their firing move and fly over 1 piece to kill, if the target is positioned right at the destination of the express.',
        },
        pieces: [...LORDS, 'rP b8', 'gT b5', 'rG c2', 'gT c5', 'gH c8'],
        demo: [{ from: 'b8', to: 'b2', express: 'c8' }],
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
        text: {
          vi: 'Nước đặc biệt: khi một bên có Diều và/hoặc Bồ câu (đã thả hay chưa) và tổng số quân còn sống <10, họ có thể *hiến tế* K và/hoặc P để đưa quân đã chết trở lại!',
          en: 'Special move: when a side has Kite and/or Pigeon (deployed or not) and <10 total pieces alive, they can *sacrifice* K and/or P to bring back piece(s) from the dead!',
        },
        pieces: [...LORDS, 'rK c2', 'rS g4', 'rT b5', 'gC h8', 'gT d7'],
        spotlight: ['c2'],
        show: [{ icons: ['K', 'P'] }],
      },
      {
        id: 'sacrifice-how',
        text: {
          vi: 'Cách làm như sau:\nNgười chơi bỏ Diều và/hoặc Bồ câu (và thêm quân khác nếu cần) ra khỏi bàn hoặc hậu cứ.',
          en: 'The procedure is as follows:\nThe player removes Kite and/or Pigeon (and more if needed) from the board or side dais.',
        },
        pieces: [...LORDS, 'rK c2', 'rS g4', 'rT b5', 'gC h8', 'gT d7'],
        then: [...LORDS, 'rT b5', 'gC h8', 'gT d7'],
      },
      {
        id: 'lives',
        text: {
          vi: 'Số mạng tính khi hiến tế: lính 1, sĩ quan 2, chỉ huy 3. Số mạng *hồi sinh* bằng số mạng đã hiến trừ 1.',
          en: 'Life counts toward a sacrifice are: soldier 1, officer 2, commander 3. Lives *resurrected* are lives sacrificed minus 1.',
        },
        pieces: [...LORDS, 'rK c2', 'rS g4', 'rT b5', 'gC h8', 'gT d7'],
        show: LIVES,
      },
      {
        id: 'lives-3',
        text: {
          vi: 'Ví dụ:\nHiến Diều và Gián điệp (tổng 4); đưa Thống chế trở lại (3).',
          en: 'For example:\nSacrifice Kite and Spy (4 total); bring back Marshall (3).',
        },
        pieces: [...LORDS, 'rK c2', 'rS g4', 'rT b5', 'gC h8', 'gT d7'],
        then: [...LORDS, 'rM e4', 'rT b5', 'gC h8', 'gT d7'],
        trade: { give: ['K', 'S'], get: ['M'] },
      },
      {
        id: 'lives-5',
        text: {
          vi: 'Hiến Bồ câu, Quân sư và một Lính (6); đưa 5 mạng trở lại.',
          en: 'Sacrifice Pigeon, Advisor, and a Troop (6); bring back 5 lives.',
        },
        pieces: [...LORDS, 'rP c2', 'rA d1', 'rT b5', 'gC h8', 'gT d7'],
        then: [...LORDS, 'rM e4', 'rC a2', 'gC h8', 'gT d7'],
        trade: { give: ['P', 'A', 'T'], get: ['M', 'C'] },
      },
      {
        id: 'choice',
        text: {
          vi: 'Lúc này đối phương có 2 lựa chọn: chọn (các) quân đã chết nào được trở lại; HOẶC chọn (các) ô trống để đặt quân đó, nhưng không được ở trong thành của đối phương.',
          en: 'The opponent now has 2 options: to choose which piece(s) among the dead to be returned; OR to choose the vacant tile(s) that it is to be placed, but not in the opponent’s castle.',
        },
        pieces: [...LORDS, 'rT b5', 'gC h8', 'gT d7'],
        show: [{ icons: ['M', 'H', 'C'] }],
        spotlight: ['a2', 'c4', 'g3'],
      },
      {
        id: 'choice-rest',
        text: {
          vi: 'Dù chọn cách nào, đối phương cũng chọn trước. Rồi người chơi quyết định phần còn lại. Nước của họ kết thúc sau khi (các) quân hồi sinh được đặt lên bàn.',
          en: 'Whatever their choice is, the opponent will do it first. Then the player will make the remaining choice. Their ply ends after the resurrected piece(s) is positioned on the board.',
        },
        pieces: [...LORDS, 'rT b5', 'gC h8', 'gT d7'],
        then: [...LORDS, 'rM a2', 'rT b5', 'gC h8', 'gT d7'],
      },
      {
        id: 'sacrifice-names',
        text: {
          vi: 'Quân hồi sinh không được trùng tên với quân đã hiến. Vì cần ít nhất một Diều hoặc một Bồ câu để bắt đầu, một người chơi thường hiến tế được 1-2 lần trong một ván.',
          en: 'The names of resurrected pieces can’t overlap with those of sacrificed ones. Since at least a Kite or a Pigeon is needed to initiate the move, a player usually can sacrifice 1-2 times in a match.',
        },
        pieces: [...LORDS, 'rT b5', 'rK g3', 'gC h8', 'gT d7'],
        show: [{ icons: ['K', 'P'] }],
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
        text: {
          vi: 'Lính {1-1}: đi thẳng. Trên đất nhà, nó tiến 1 bước.',
          en: 'Troop {1-1}: moves orthogonally. On home soil, it goes 1 step forward.',
        },
        pieces: [...LORDS, 'rT c4'],
        showMoves: 'c4',
        demo: [{ from: 'c4', to: 'c5' }],
      },
      {
        id: 'troop-side',
        text: {
          vi: 'Trên đất địch, nó còn đi ngang được.',
          en: 'On enemy soil, it can also move sideways.',
        },
        pieces: [...LORDS, 'rT b6'],
        showMoves: 'b6',
        demo: [{ from: 'b6', to: 'c6' }],
      },
      {
        id: 'veteran',
        text: {
          vi: 'Nói chung, Lính không bao giờ được lùi, nhưng khi tới hàng cuối của địch, nó thành cựu binh và từ đó được đi lùi.',
          en: 'Generally, Troops can never go back, but once a soldier reaches the enemy’s last row, it becomes a veteran and from then can move backward.',
        },
        pieces: [...LORDS, 'rT b9'],
        demo: [{ from: 'b9', to: 'b10' }, { from: 'b10', to: 'b9' }],
      },
      {
        id: 'troop-cross',
        text: {
          vi: 'Lính phải dùng thế qua sông (đi chéo) khi sang sông.',
          en: 'Troop must use the crossing maneuver (move diagonally) when passing the river.',
        },
        pieces: [...LORDS, 'rT c5'],
        showMoves: 'c5',
        demo: [{ from: 'c5', to: 'b6' }],
      },
      {
        id: 'charges',
        text: {
          vi: 'Trong một ván, mỗi người chơi có 3 lượt *xung phong*; mỗi lượt tạm thời cho một quân lính tầm đi {1-2} trong 1 nước.',
          en: 'During a match, each player has 3 *charges*; each will temporarily give a particular soldier a range of {1-2} for 1 ply.',
        },
        pieces: [...LORDS, 'rT c3'],
        showMoves: 'c3',
        demo: [{ from: 'c3', to: 'c5', charge: 1 }],
      },
      {
        id: 'hurrah',
        text: {
          vi: 'Để xung phong, họ phải hô thật to “**HURRAH!!**” và đấm mạnh dứt khoát lên trời; chỉ khi đó lượt xung phong mới được công nhận và quân cờ mới có thêm bước.',
          en: 'To use charge, they must shout “**HURRAH!!**” loudly and punch decisively upward into the air – only then will the charge be acknowledged and the piece will have its extra step.',
        },
        pieces: [...LORDS, 'rT c3'],
        showMoves: 'c3',
        labels: ['c4:1', 'c5:2'],
        demo: [{ from: 'c3', to: 'c5', charge: 1 }],
      },
      {
        id: 'hurrah3',
        text: {
          vi: 'Họ cũng có thể dùng cả 3 lượt cùng lúc: chỉ cần hô và đấm 3 lần, quân lính sẽ được +2 vào số bước tối đa.',
          en: 'They also have the option to use all 3 charges at once: just shout and punch 3 times and a soldier will get +2 to its maximum step number.',
        },
        pieces: [...LORDS, 'rT c2'],
        labels: ['c3:1', 'c4:2', 'c5:3'],
        demo: [{ from: 'c2', to: 'c5', charge: 3 }],
      },
      {
        id: 'hurrah-weak',
        text: {
          vi: 'Lưu ý: nếu ai đó quyết định xung phong mà hô không đủ khí thế, quân lính của họ không được +1 bước, nhưng họ vẫn mất một lượt xung phong như thường.',
          en: 'Note: if someone decides to charge but doesn’t shout enthusiastically, their soldier won’t receive +1 step but they will still lose a charge all the same.',
        },
        pieces: [...LORDS, 'rT c3'],
        spotlight: ['c3'],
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
        text: {
          vi: 'Biệt kích {1-1}: trước ván, mỗi bên bí mật gắn *phù hiệu* vào mặt dưới của Lính: Đỏ 2 quân, Xanh 3 quân.',
          en: 'Ranger {1-1}: before the match, each side secretly put *insignias* on the underneath of Troops: 2 for Red & 3 for Green.',
        },
        pieces: 'full',
        spotlight: ['d4', 'f4'],
        secret: true,
        trade: { give: ['T'], get: ['R'] },
      },
      {
        id: 'ranger-move',
        text: {
          vi: 'Khi đã lộ diện, 5 quân đặc nhiệm này, gọi là Biệt kích, đi chéo được và không chịu Luật Sông, tức là qua sông chỉ tốn 1 bước.',
          en: 'If and once revealed, these 5 special ops, called Rangers, can move diagonally and ignore the River Law, i.e. crossing it only costs 1 step.',
        },
        pieces: [...LORDS, 'rT! d4'],
        showMoves: 'd4',
        demo: [{ from: 'd4', to: 'e5' }, { from: 'e5', to: 'f6' }],
      },
      {
        id: 'ranger-rules',
        text: {
          vi: 'Chúng vẫn phải theo luật chung của Lính: ví dụ, không được đi chéo lùi cho tới khi thành Biệt kích cựu binh.',
          en: 'They still must observe general rules for Troops – for example, they can’t move diagonally backward until becoming veteran Rangers.',
        },
        pieces: [...LORDS, 'rT! c7'],
        showMoves: 'c7',
      },
      {
        id: 'ranger-show',
        text: {
          vi: 'Người chơi cho Biệt kích lộ diện bằng cách gỡ phù hiệu ở mặt sau và gắn vào chỗ lõm ở mặt trước để đối phương biết.',
          en: 'A player uncovers their Ranger by removing the insignia on the backside and place it in the hollow on the front side to let the opponent know.',
        },
        pieces: [...LORDS, 'rT? c4'],
        secret: true,
        demo: [{ from: 'c4', to: 'd5' }],
      },
      {
        id: 'ranger-dead',
        text: {
          vi: 'Nếu một Biệt kích chưa lộ diện bị hạ, nó được đặt vào nghĩa địa của đối phương và phù hiệu của nó có thể được cho thấy.',
          en: 'If an undercover Ranger is killed, it’s placed in the opponent’s graveyard and its insignia can be revealed.',
        },
        pieces: [...LORDS, 'rT? c4', 'gC c8'],
        secret: true,
        demo: [{ from: 'c8', to: 'c4' }],
      },
      {
        id: 'no-turning',
        text: {
          vi: 'Lưu ý: Biệt kích và Lính, như hầu hết các quân, không được đổi hướng khi đã bắt đầu đi.',
          en: 'Note: Ranger and Troop, like most pieces, can’t change the direction of their movement once begun moving.',
        },
        pieces: [...LORDS, 'rT! c2'],
        labels: ['d3:1', 'e4:2'],
        demo: [{ from: 'c2', to: 'e4', charge: 1 }],
      },
      {
        id: 'turning',
        text: {
          vi: 'Tuy vậy, thế qua sông đi chéo có bản chất khác với nước đi bình thường của Biệt kích (hay Lính). Do đó, nếu qua sông rồi mà Biệt kích vẫn còn bước, nó không bắt buộc phải đi tiếp theo đường chéo.',
          en: 'That said, the diagonal crossing maneuver is of different nature from a Ranger (or a Troop)’s normal move. Therefore, if after crossing the river, a Ranger still has movement(s) left, it doesn’t have to continue going diagonally.',
        },
        pieces: [...LORDS, 'rT! c5'],
        labels: ['d6:1', 'd7:2'],
        demo: [{ from: 'c5', to: 'd7', charge: 1 }],
      },
    ],
  },
  {
    id: 'notation',
    icon: 'notation',
    title: { vi: 'Ghi biên bản', en: 'Game recording' },
    lessons: [
      {
        id: 'notation',
        text: {
          vi: 'Vài lưu ý về ghi ván cờ: Cờ Ta dùng hệ thống ký hiệu rất giống cờ vua. Tuy nhiên, có vài nước mới không có trong cờ vua:\nTrong khi quân cờ vua mỗi lần chỉ ăn được một quân, Voi của Cờ Ta có thể xuyên phá 2 quân, Diều 3 và Pháo có thể tới 4 quân chỉ trong một đòn! Vì vậy, bạn có thể ghi bao nhiêu dấu × (x hoặc Unicode 00D7) tuỳ cần. Ví dụ: 8. G××××b7',
          en: 'Some notes on game recording: Cota employs a very similar notation system to chess’. However, there are some novel moves that don’t exist in chess:\nWhile chess pieces can only kill one other at a time, Cota’s Elephant can make 2 piercing kills, Kite 3 and Gun potentially 4 kills with just a single attack! Therefore, you can add as many × (x or Unicode 00D7) as needed. Example: 8. G××××b7',
        },
        pieces: [...LORDS, 'rG b3', 'rT b5', 'gH b7', 'gT a8', 'gT b8', 'gT c8'],
        demo: [{ from: 'b3', to: 'b7', kind: 'fire' }],
      },
      {
        id: 'notation-charge',
        text: {
          vi: 'Việc xung phong có thể ghi thêm bằng ký tự — sau tên quân. Xung phong ba lần trong 1 nước là ——. Ví dụ: 2… T—b5?!, hoặc 18. R——×d8+',
          en: 'Using charge can be optionally denoted by letter — after the piece name. Triple charge in 1 ply is ——. Example: 2… T—b5?!, or 18. R——×d8+',
        },
        pieces: [...LORDS, 'gT c7'],
        demo: [{ from: 'c7', to: 'b5', charge: 1 }],
      },
      {
        id: 'notation-morph',
        text: {
          vi: 'Quân sư hoá thân và Biệt kích lộ diện đều dùng ký hiệu >. Ví dụ: 36…Ad2>H+, hoặc 5. T>R×f6!',
          en: 'Advisor morphing and Ranger revelation both use the symbol > to depict. Example: 36…Ad2>H+, or 5. T>R×f6!',
        },
        pieces: [...LORDS, 'rT? f5', 'gH f6'],
        secret: true,
        demo: [{ from: 'f5', to: 'f6', reveal: true }],
      },
      {
        id: 'notation-surround',
        text: {
          vi: 'Cơ chế vây dùng ký hiệu [] khi bắt sống và {} khi tiêu diệt một quân. Chúng được đặt quanh vị trí của quân xấu số. Ví dụ: 12. Mc6[d4], hoặc 17…Cg4{f5}',
          en: 'The surrounding mechanism uses symbols [] for a capture, and {} for a piece’s destruction. They are put around the position of the ill-fated piece. Example: 12. Mc6[d4], or 17…Cg4{f5}',
        },
        pieces: [...LORDS, 'gC g5', 'rH f5', 'gT f7', 'gE f3', 'gC d5', 'gH h5'],
        demo: [{ from: 'g5', to: 'g4' }],
      },
      {
        id: 'notation-check',
        text: {
          vi: 'Khác với cờ vua, nơi chỉ có thể chiếu đôi, trong Cờ Ta bạn có thể chiếu ba, bốn, thậm chí năm chỉ với 1 nước! Vì vậy, ký hiệu + sau nước chiếu không bắt buộc, nhưng nếu muốn ghi lại trọn vẹn sự xuất sắc của nước đi vinh quang ấy, cứ thêm bao nhiêu dấu + tuỳ thích! Ví dụ: 23…Pe4+++++',
          en: 'Unlike chess where one can only double check, in Cota you have the ability to do triple, quadruple, and even quintuple check with just 1 move! Therefore, the + symbol after a checking move is not formally needed, but if you want to fully record all the brilliance of your glorious move, feel free to add as many + as it deserves! Example: 23…Pe4+++++',
        },
        pieces: ['rL e1', 'gL e10', 'rC e6', 'rH e8'],
        demo: [{ from: 'e8', to: 'c9' }],
      },
      {
        id: 'notation-swap',
        text: {
          vi: 'Nước đổi chỗ giữa Chúa và Quân sư dùng ký hiệu = và ghi cả hai ô đến. Ví dụ: 11. Cf6+ Le8=Af9',
          en: 'The swapping move between Lord and Advisor uses the symbol = and includes both destinations in notation. Example: 11. Cf6+ Le8=Af9',
        },
        pieces: ['rL e1', 'gL f9', 'gA e8'],
        demo: [{ from: 'f9', to: 'e8', kind: 'swap' }],
      },
      {
        id: 'notation-express',
        text: {
          vi: 'Nước chuyển phát nhanh dùng ký hiệu ⇋ (Unicode 21CB) giữa nước của Bồ câu và nước của quân ta. Ví dụ: 25. Pg1⇋H×h8',
          en: 'The express move uses symbol ⇋ (Unicode 21CB) between Pigeon’s movement and that of its ally. Example: 25. Pg1⇋H×h8',
        },
        pieces: [...LORDS, 'rP g8', 'gT g5', 'rH h1', 'gC h8'],
        demo: [{ from: 'g8', to: 'g1', express: 'h8' }],
      },
      {
        id: 'notation-veteran',
        text: {
          vi: 'Tư cách cựu binh có thể ghi thêm bằng chữ v trước tên quân. Ví dụ: 50. vTg9',
          en: 'The veteran status can be optionally denoted by letter v before the piece name. Example: 50. vTg9',
        },
        pieces: [...LORDS, 'rT g9'],
        demo: [{ from: 'g9', to: 'g10' }, { from: 'g10', to: 'g9' }],
      },
      {
        id: 'notation-sacrifice',
        text: {
          vi: 'Nước hiến tế được ghi bằng ký hiệu \\ hoặc /, đặt giữa P, K và/hoặc các chữ khác (viết tắt của những quân bị hiến) và tên cùng vị trí của quân hồi sinh, cách nhau bằng dấu gạch nối nếu có nhiều quân. Nếu đối phương chọn vị trí, dùng \\. Nếu đối phương chọn quân, dùng /. Vài ví dụ: 39…KS\\Mg10, hoặc 42. PATi4/Bc7-Ke9-Rd8+',
          en: 'The sacrifice move is described by symbols \\ or /, placed between P, K, and/or other letters (short for pieces sacrificed) and the name & position of the resurrected, which are separated from each other by a hyphen if there are many. In case the opponent chooses the position, use \\. If the opponent chooses the piece, use /. Some examples: 39…KS\\Mg10, or 42. PATi4/Bc7-Ke9-Rd8+',
        },
        pieces: [...LORDS, 'gK c9', 'gS b6', 'rC h3', 'rT d4'],
        then: [...LORDS, 'gM g10', 'rC h3', 'rT d4'],
        trade: { give: ['K', 'S'], get: ['M'] },
      },
      {
        id: 'notation-win',
        text: {
          vi: 'Nước thắng, tức nước hạ Chúa, được ghi thêm chữ W ở sau. Ví dụ: 27. K×e10W',
          en: 'The winning move that kills Lord is noted by the letter W after it. Example: 27. K×e10W',
        },
        pieces: [...LORDS, 'rK e6', 'rT e2'],
        demo: [{ from: 'e6', to: 'e10' }],
      },
    ],
  },
  {
    id: 'points',
    icon: 'points',
    title: { vi: 'Điểm giải đấu', en: 'Tournament points' },
    lessons: [
      {
        id: 'points',
        text: {
          vi: 'Trong các giải đấu chính thức, điểm nên được trao theo kết quả:\nVán hoà: mỗi người chơi được 1 điểm',
          en: 'In official tournaments, points should be awarded according to performance:\nA draw match gives each player 1 point',
        },
        pieces: 'full',
      },
      {
        id: 'points-kill',
        text: {
          vi: 'Thắng do\nnước hạ Chúa: người thắng 3 điểm; đối thủ 0',
          en: 'A win by\nkilling move: player 3 points; opponent 0',
        },
        pieces: [...LORDS, 'rC e7'],
        demo: [{ from: 'e7', to: 'e10' }],
      },
      {
        id: 'points-rules',
        text: {
          vi: 'đối phương phạm luật hai lần: người thắng 2; đối thủ -2',
          en: 'enemy violating rules twice: player 2; opponent -2',
        },
        pieces: 'full',
        under: WIN_BY,
      },
      {
        id: 'points-forfeit',
        text: {
          vi: 'đối phương bỏ cuộc: 4; -1',
          en: 'enemy forfeiting: 4; -1',
        },
        pieces: 'full',
        under: WIN_BY,
      },
      {
        id: 'points-capture',
        text: {
          vi: 'bắt sống Chúa địch (khiến trên bàn có 2 Chúa cùng màu): 6; 0',
          en: 'capturing enemy Lord (leading to the board having 2 Lords of the same color): 6; 0',
        },
        pieces: ['rL e1', 'gL e9', 'rC d9', 'rM f9', 'rT e8', 'rC a10'],
        demo: [{ from: 'a10', to: 'e10' }],
        under: WIN_BY,
      },
    ],
  },
  {
    id: 'ready',
    icon: 'ready',
    title: { vi: 'Sẵn sàng', en: 'Ready' },
    lessons: [
      {
        id: 'fun',
        text: {
          vi: 'Vậy là xong! Hãy cùng chơi Cờ Ta thật vui nhé',
          en: 'And that’s it! Let’s have a lot of fun with Cota',
        },
        pieces: 'full',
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
