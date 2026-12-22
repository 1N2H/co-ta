// Tutorial lessons, in the order of the rule book. Positions and demo moves are
// played through the real rules engine, so every animation is a legal move.

import type { MoveKind } from '../../engine';
import type { Lang } from '../i18n';

export interface DemoMove {
  from: string; // tile, or "dais:B" for a piece waiting on the dais
  to: string;
  kind?: MoveKind;
  charge?: 0 | 1 | 3;
  /** Pigeon express: destination of the ally that moves after the Pigeon. */
  express?: string;
}

export interface Lesson {
  id: string;
  title: Record<Lang, string>;
  text: Record<Lang, string>;
  /** "full" = starting position; otherwise pieces like "rC a1", "gT b9", "rT! c4" (revealed Ranger), "rB dais". */
  pieces: 'full' | string[];
  spotlight?: string[];
  /** Show the legal moves of the piece on this tile before the demo starts. */
  showMoves?: string;
  demo?: DemoMove[];
  /** Interactive step: the player must make this move. */
  task?: { from: string; to: string; hint: Record<Lang, string> };
}

const castle = ['d1', 'e1', 'f1', 'd2', 'e2', 'f2', 'd3', 'e3', 'f3', 'd8', 'e8', 'f8', 'd9', 'e9', 'f9', 'd10', 'e10', 'f10'];
const riverBanks = ['a5', 'b5', 'c5', 'd5', 'e5', 'f5', 'g5', 'h5', 'i5', 'a6', 'b6', 'c6', 'd6', 'e6', 'f6', 'g6', 'h6', 'i6'];

export const LESSONS: Lesson[] = [
  {
    id: 'welcome',
    title: { vi: 'Chào mừng đến với Cờ Ta', en: 'Welcome to Cota' },
    text: {
      vi: 'Cờ Ta là cuộc chiến giữa hai phe: Đỏ là quân Trịnh, Xanh là quân Nguyễn. Đỏ đi trước, rồi hai bên lần lượt đi. Mỗi lần một bên hành động gọi là một nước. Muốn thắng, bạn phải hạ được Chúa của đối phương.',
      en: 'Cota is a battle between two armies: Red for the Trịnh and Green for the Nguyễn. Red moves first, then the players alternate. One side’s action is called a ply. To win, you must kill the enemy Lord.',
    },
    pieces: 'full',
  },
  {
    id: 'board',
    title: { vi: 'Bàn cờ', en: 'The board' },
    text: {
      vi: 'Bàn cờ có 90 ô tròn: 10 hàng (1 đến 10) và 9 cột (a đến i). Ô đen và ô trắng xen kẽ nhau, nên khi một quân đi chéo, nó luôn đứng trên ô cùng màu. Đi ngang hoặc dọc là đi thẳng theo hàng hoặc cột.',
      en: 'The board has 90 round tiles: 10 rows (1 to 10) and 9 columns (a to i). Black and white tiles alternate, so a piece moving diagonally always stays on the same colour. Moving orthogonally means staying on the same row or column.',
    },
    pieces: ['rL e1', 'gL e10'],
    spotlight: ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8', 'i9'],
  },
  {
    id: 'castle',
    title: { vi: 'Thành và tường thành', en: 'Castles and walls' },
    text: {
      vi: 'Khung đỏ và khung xanh là tường thành của mỗi phe. Chín ô bên trong là thành. Chúa luôn ở trong thành. Tường thành còn chắn được mảnh nổ lan của Pháo và Diều.',
      en: 'The red and green frames are the castle walls. The nine tiles inside are the castle. The Lord always stays inside it, and the walls also block the collateral of Guns and Kites.',
    },
    pieces: ['rL e1', 'gL e10'],
    spotlight: castle,
  },
  {
    id: 'river',
    title: { vi: 'Dòng sông và Luật Sông', en: 'The river and the River Law' },
    text: {
      vi: 'Dải xanh dương ở giữa là dòng sông. Xe, Ngựa, Pháo và Lính là quân thường, phải theo Luật Sông: qua sông tốn 2 bước. Nếu chỉ còn 1 bước khi ở bờ sông, quân vẫn qua được nếu ô bên kia còn trống. Xe dưới đây đi 7 bước: a1 lên a5 mất 4 bước, qua sông mất 2 bước, rồi thêm 1 bước tới a7.',
      en: 'The blue strip is the river. Chariots, Horses, Guns and Troops are common pieces and obey the River Law: crossing costs 2 steps. With only 1 step left at the bank, a piece may still cross if the tile beyond is vacant. This Chariot uses its 7 steps: 4 to reach a5, 2 to cross, 1 more to a7.',
    },
    pieces: ['rL e1', 'gL e10', 'rC a1'],
    spotlight: [...riverBanks, 'a1', 'a2', 'a3', 'a4', 'a7'],
    showMoves: 'a1',
    demo: [{ from: 'a1', to: 'a7' }],
  },
  {
    id: 'classes',
    title: { vi: 'Phân loại quân', en: 'Kinds of pieces' },
    text: {
      vi: 'Quân độc nhất (Chúa, Quân sư, Thống chế, Voi, Diều, Gián điệp, Quân nhạc, Bồ câu) không bị dòng sông cản. Quân chỉ huy (Chúa, Quân sư, Thống chế) dày hơn, Lính nhỏ hơn. Gián điệp, Quân nhạc và Bồ câu là quân không tham chiến: lúc đầu chúng chờ ở hậu cứ, và đưa một quân ra bàn tốn trọn một nước.',
      en: 'Unique pieces (Lord, Advisor, Marshall, Elephant, Kite, Spy, Band, Pigeon) ignore the river. Commanders (Lord, Advisor, Marshall) are thicker; soldiers are smaller. Spy, Band and Pigeon are noncombatants: they start on the side dais, and deploying one takes a full ply.',
    },
    pieces: 'full',
    spotlight: ['d1', 'e1', 'f1', 'd10', 'e10', 'f10'],
  },
  {
    id: 'lord',
    title: { vi: 'Chúa {1-1}', en: 'Lord {1-1}' },
    text: {
      vi: 'Chúa đi 1 ô ngang hoặc dọc, và không bao giờ ra khỏi thành. Khi đứng cạnh Quân sư (kể cả chéo), Chúa có thể đổi chỗ với Quân sư, nhưng không được đổi hai nước liên tiếp. Mất Chúa là thua.',
      en: 'The Lord moves 1 tile orthogonally and never leaves its castle. Next to its Advisor (diagonals too) it may swap places with it, but not on two consecutive plies. Losing the Lord loses the game.',
    },
    pieces: ['rL e1', 'rA d2', 'gL e10'],
    spotlight: castle.slice(0, 9),
    showMoves: 'e1',
    demo: [{ from: 'e1', to: 'd2', kind: 'swap' }],
  },
  {
    id: 'advisor',
    title: { vi: 'Quân sư {1-1}', en: 'Advisor {1-1}' },
    text: {
      vi: 'Quân sư đi chéo 1 ô trong thành. Khi phe mình đã mất 1 Xe, 1 Pháo, 1 Ngựa và 3 quân trong nhóm Thống chế, Diều, Voi, Gián điệp, Quân nhạc, Bồ câu, Quân sư được đi tới 2 ô và ra khỏi thành. Nếu vào được thành địch, nó có thể hoá thành bất kỳ quân nào, trừ Chúa.',
      en: 'The Advisor moves 1 tile diagonally inside the castle. Once a Chariot, a Gun, a Horse and 3 of Marshall/Kite/Elephant/Spy/Band/Pigeon are dead, it moves up to 2 and may leave. Entering the enemy castle, it may morph into any piece but the Lord.',
    },
    pieces: ['rL e1', 'rA d1', 'gL e10'],
    showMoves: 'd1',
    demo: [{ from: 'd1', to: 'e2' }],
  },
  {
    id: 'marshall',
    title: { vi: 'Thống chế {1-2}', en: 'Marshall {1-2}' },
    text: {
      vi: 'Thống chế đi 1 hoặc 2 ô theo đường thẳng: ngang, dọc hoặc chéo. Là quân độc nhất nên qua sông như đi trên đất bằng.',
      en: 'The Marshall moves 1 or 2 tiles in a straight line: orthogonally or diagonally. Being unique, it crosses the river like ordinary ground.',
    },
    pieces: ['rL e1', 'gL e10', 'rM e5'],
    showMoves: 'e5',
    demo: [
      { from: 'e5', to: 'g7' },
      { from: 'g7', to: 'g9' },
    ],
  },
  {
    id: 'chariot',
    title: { vi: 'Xe {1-7}', en: 'Chariot {1-7}' },
    text: {
      vi: 'Xe đi ngang hoặc dọc từ 1 đến 7 bước, không nhảy qua quân khác. Muốn ăn quân địch, Xe dừng đúng ở ô của quân đó.',
      en: 'The Chariot moves 1 to 7 steps orthogonally and cannot jump. To kill, it stops on the enemy’s tile.',
    },
    pieces: ['rL e1', 'gL e10', 'rC a3', 'gH g3'],
    showMoves: 'a3',
    demo: [{ from: 'a3', to: 'g3' }],
  },
  {
    id: 'horse',
    title: { vi: 'Ngựa {2-3}', en: 'Horse {2-3}' },
    text: {
      vi: 'Ngựa đi theo thứ tự chéo, thẳng, chéo tới góc đối diện của hình chữ nhật 1×2 (2 bước) hoặc 2×3 (3 bước). Ngựa bị cản nếu có quân chắn trên đường đi, và phải theo Luật Sông.',
      en: 'The Horse moves diagonal, orthogonal, diagonal to the far corner of a 1×2 (2 steps) or 2×3 (3 steps) rectangle. It is blocked by pieces on its path and obeys the River Law.',
    },
    pieces: ['rL e1', 'gL e10', 'rH e3'],
    showMoves: 'e3',
    demo: [
      { from: 'e3', to: 'g4' },
      { from: 'g4', to: 'e5' },
    ],
  },
  {
    id: 'elephant',
    title: { vi: 'Voi xuyên phá', en: 'Elephant — piercing' },
    text: {
      vi: 'Voi đi chéo 1 đến 3 ô, hoặc 1 ô tiến hay ngang. Voi xuyên phá: hạ tối đa 2 quân trên đường đi, miễn là quân chết cuối cùng là quân địch, và có thể dừng ở bất kỳ ô nào phía sau. Ở đây Voi hạ cả Lính ta lẫn Lính địch.',
      en: 'The Elephant moves 1–3 tiles diagonally, or 1 forward or sideways. It pierces: it may kill up to 2 pieces on its path as long as the last one is an enemy, and stop anywhere beyond. Here it kills its own Troop and an enemy Troop.',
    },
    pieces: ['rL e1', 'gL e10', 'rE c3', 'rT d4', 'gT e5'],
    spotlight: ['c3', 'd4', 'e5', 'f6'],
    demo: [{ from: 'c3', to: 'f6' }],
  },
  {
    id: 'gun',
    title: { vi: 'Pháo và mảnh đạn', en: 'Gun and shrapnel' },
    text: {
      vi: 'Pháo đi thường 1 đến 3 ô ngang hoặc dọc, không ăn được, và qua sông phải đi chéo. Khi bắn (2 đến 9 ô), Pháo bay qua đúng 1 quân để hạ quân địch phía sau. Mảnh đạn hình quạt trúng 3 ô phía trước điểm rơi: Lính ở đó chết, quân khác bị choáng 1 lượt.',
      en: 'The Gun moves 1–3 tiles orthogonally without killing and crosses the river diagonally. Firing (2–9 tiles), it flies over exactly one piece to kill the enemy behind. A fan of shrapnel hits 3 tiles beyond: soldiers there die, other pieces are stunned for a turn.',
    },
    pieces: ['rL e1', 'gL e10', 'rG b3', 'rT b5', 'gH b8', 'gT b9', 'gC a9'],
    spotlight: ['b3', 'b5', 'b8', 'a9', 'b9', 'c9'],
    demo: [{ from: 'b3', to: 'b8', kind: 'fire' }],
  },
  {
    id: 'kite',
    title: { vi: 'Diều', en: 'Kite' },
    text: {
      vi: 'Diều cần một quân ta làm "người điều khiển" trên cùng một đường thẳng, không bị cản. Nếu quân đó cách Diều d ô, Diều bay đúng d ô theo một trong 7 hướng còn lại. Khi hạ quân, ô ngay trước và ngay sau trên đường bay bị nổ lan. Ở đây Lính e3 cách 2 ô, nên Diều bay 2 ô.',
      en: 'The Kite needs an ally on a clear straight line as its controller. If that ally is d tiles away, the Kite flies exactly d tiles in any of the 7 other directions. When it kills, the tiles just before and after on its path take collateral. Here the Troop on e3 is 2 away, so the Kite flies 2.',
    },
    pieces: ['rL e1', 'gL e10', 'rK e5', 'rT e3'],
    showMoves: 'e5',
    demo: [{ from: 'e5', to: 'g7' }],
  },
  {
    id: 'troop',
    title: { vi: 'Lính {1-1}', en: 'Troop {1-1}' },
    text: {
      vi: 'Lính đi thẳng 1 ô và không được lùi. Qua sông, Lính phải đi chéo. Sang đất địch, Lính được đi ngang. Tới hàng cuối của địch, Lính thành cựu binh và được đi lùi.',
      en: 'A Troop moves 1 tile forward and never back. It crosses the river diagonally. On enemy soil it may also move sideways. On the enemy’s last row it becomes a veteran and may move back.',
    },
    pieces: ['rL e1', 'gL e10', 'rT c4'],
    spotlight: ['c4', 'c5', 'b6', 'a6'],
    demo: [
      { from: 'c4', to: 'c5' },
      { from: 'c5', to: 'b6' },
      { from: 'b6', to: 'a6' },
    ],
  },
  {
    id: 'hurrah',
    title: { vi: 'HURRAH!! Xung phong', en: 'HURRAH!! Charge' },
    text: {
      vi: 'Mỗi bên có 3 lượt xung phong. Khi đi Lính, ô màu cam là ô chỉ tới được khi xung phong. Bấm vào đó, rồi hô thật to "HURRAH!!" vào micro: Lính được thêm 1 bước. Hô 3 lần thì thêm 2 bước. Hô không đủ to vẫn mất lượt xung phong.',
      en: 'Each side has 3 charges. When moving a Troop, orange tiles are reachable only with a charge. Tap one and shout "HURRAH!!" into the microphone: the soldier gets +1 step (shout 3 times for +2). A weak shout still spends the charge.',
    },
    pieces: ['rL e1', 'gL e10', 'rT c3'],
    showMoves: 'c3',
    demo: [{ from: 'c3', to: 'c5', charge: 1 }],
  },
  {
    id: 'ranger',
    title: { vi: 'Biệt kích', en: 'Ranger' },
    text: {
      vi: 'Trước ván, mỗi bên bí mật chọn Lính làm Biệt kích (Đỏ 2, Xanh 3). Khi lộ diện, Biệt kích đi được cả chéo và không theo Luật Sông. Lộ diện là một lựa chọn trong nước đi; đối phương chỉ biết khi bạn lộ diện.',
      en: 'Before the game each side secretly picks Troops as Rangers (Red 2, Green 3). Once revealed, a Ranger may also move diagonally and ignores the River Law. Revealing is part of a move; the opponent only learns it then.',
    },
    pieces: ['rL e1', 'gL e10', 'rT! d4'],
    showMoves: 'd4',
    demo: [
      { from: 'd4', to: 'e5' },
      { from: 'e5', to: 'f6' },
    ],
  },
  {
    id: 'band',
    title: { vi: 'Quân nhạc {2-2}', en: 'Band {2-2}' },
    text: {
      vi: 'Quân nhạc được thả vào 4 hàng phía nhà, sau đó bay tới ô cách 2 ô. Quân nhạc không ăn quân, nhưng cổ vũ: quân ta đứng kề được +1 bước tối đa, quân địch đứng kề bị −1. Diều và Bồ câu không bị ảnh hưởng.',
      en: 'The Band deploys on its own lower 4 rows, then flies to tiles 2 away. It cannot kill, but its morale aura gives adjacent allies +1 max step and adjacent enemies −1. Kites and Pigeons are not affected.',
    },
    pieces: ['rL e1', 'gL e10', 'rB dais', 'rT d3'],
    demo: [{ from: 'dais:B', to: 'e4' }],
  },
  {
    id: 'spy',
    title: { vi: 'Gián điệp {2-3}', en: 'Spy {2-3}' },
    text: {
      vi: 'Gián điệp được thả vào 8 hàng phía nhà. Nó đi chéo, có thể đổi hướng sau mỗi bước và phải rẽ ít nhất một lần. Trên đất địch, Gián điệp tàng hình: không bị vây, chỉ Gián điệp địch hoặc quân chỉ huy mới hạ được. Ở đó nó còn phá hoại quân địch đứng kề: sĩ quan bị trói, Lính bị choáng. Trên đất nhà, Gián điệp không có hai khả năng này, nhưng đứng cạnh Gián điệp địch thì làm nó lộ diện.',
      en: 'The Spy deploys on its own lower 8 rows. It moves diagonally, may turn after each step and must turn at least once. On enemy soil it is invisible: it cannot be surrounded and only the enemy Spy or a commander can kill it. There it also sabotages adjacent enemies: officers are tied, soldiers stunned. At home it has neither power, but standing next to an enemy Spy it exposes it.',
    },
    pieces: ['rL e1', 'gL e10', 'rS e8', 'gT d7', 'gC c9'],
    showMoves: 'e8',
  },
  {
    id: 'pigeon',
    title: { vi: 'Bồ câu chuyển quân', en: 'Pigeon express' },
    text: {
      vi: 'Bồ câu bay ngang, dọc hoặc chéo, qua ít nhất 1 quân, và đáp cạnh một quân ta. Quân đó có thể "chuyển phát nhanh": đi đúng quãng đường Bồ câu vừa bay, nhưng theo chiều ngược lại, bỏ qua giới hạn hướng, số bước và sông. Ở đây Bồ câu bay a3 tới c3, Xe d4 được chuyển tới b4.',
      en: 'The Pigeon flies orthogonally or diagonally over at least one piece to land next to an ally. That ally may then express: repeat the flight in the opposite direction, ignoring its own direction, step and river limits. Here the Pigeon flies a3→c3 and the Chariot expresses d4→b4.',
    },
    pieces: ['rL e1', 'gL e10', 'rP a3', 'gT b3', 'rC d4'],
    spotlight: ['a3', 'b3', 'c3', 'd4', 'c4', 'b4'],
    demo: [{ from: 'a3', to: 'c3', express: 'b4' }],
  },
  {
    id: 'stun',
    title: { vi: 'Choáng, trói và nổ lan', en: 'Stunned, tied and collateral' },
    text: {
      vi: 'Quân bị choáng (biểu tượng 💫) không đi được trong một lượt đầy đủ: nước kế tiếp của đối phương và nước kế tiếp của phe mình. Quân bị trói vẫn đi được nhưng không ăn được. Nổ lan từ Pháo và Diều trúng cả quân ta lẫn quân địch.',
      en: 'A stunned piece (💫) cannot move for a full turn: the opponent’s next ply and its own next ply. A tied piece can move but cannot kill. Collateral from Guns and Kites hits allies and enemies alike.',
    },
    pieces: ['rL e1', 'gL e10', 'rG b3', 'rT b5', 'gH b8', 'gC a9', 'gE c9'],
    demo: [{ from: 'b3', to: 'b8', kind: 'fire' }],
  },
  {
    id: 'surround',
    title: { vi: 'Vây', en: 'Surround' },
    text: {
      vi: '4 quân địch đứng đối xứng quanh một quân, cùng khoảng cách, đường ở giữa trống: kiểu trên–dưới–trái–phải hoặc kiểu 4 góc chéo. Cách 1 ô: quân bị bắt sống và đổi phe. Cách 2 ô: bị tiêu diệt. Cách 3 ô: bị choáng. Ở biên chỉ cần 3 quân, ở góc chỉ cần 2.',
      en: 'Four enemies symmetric around a piece at the same distance with clear lines, either up/down/left/right or on the four diagonal corners. At 1 tile the piece is captured and changes side; at 2 it is destroyed; at 3 it is stunned. On an edge 3 pieces suffice, in a corner 2.',
    },
    pieces: ['rL e1', 'gL e10', 'gH e5', 'rT e4', 'rC d5', 'rC f5', 'rC e8'],
    spotlight: ['e4', 'd5', 'e5', 'f5', 'e6', 'e8', 'e7'],
    demo: [{ from: 'e8', to: 'e6' }],
  },
  {
    id: 'sacrifice',
    title: { vi: 'Hiến tế', en: 'Sacrifice' },
    text: {
      vi: 'Khi còn Diều hoặc Bồ câu và tổng số quân còn sống dưới 10, bạn có thể hiến chúng (và quân khác, trừ Chúa) để hồi sinh quân đã chết. Lính 1 mạng, sĩ quan 2 mạng, chỉ huy 3 mạng. Số mạng hồi sinh bằng số mạng hiến trừ 1. Đối phương chọn trước: hoặc chọn những quân được về, rồi bạn đặt chúng; hoặc chọn ô, khi đó hai bên luân phiên: đối phương chọn một ô, bạn đặt một quân vào đó, lặp lại cho đến hết số mạng.',
      en: 'With a Kite or Pigeon alive and fewer than 10 living pieces in all, you may offer them (and other pieces, never the Lord) to bring back the dead. Soldier 1 life, officer 2, commander 3; lives back = lives offered − 1. The opponent chooses first: either which pieces return (then you place them), or the tiles, taking turns: they pick a tile, you put a piece on it, until the lives are used.',
    },
    pieces: ['rL e1', 'gL e10', 'rK c1', 'rP dais'],
    spotlight: ['c1'],
  },
  {
    id: 'win',
    title: { vi: 'Thắng, hoà và bỏ lượt', en: 'Winning, draws and skipping' },
    text: {
      vi: 'Bạn thắng khi hạ được Chúa đối phương, kể cả khi bắt sống Chúa bằng vây. Được phép bỏ lượt, nhưng không quá 2 lần liên tiếp. Nếu cả hai bên cùng bỏ lượt hai lần liên tiếp, ván hoà. Hết giờ, hoặc đối phương đầu hàng, bạn cũng thắng.',
      en: 'You win by killing the enemy Lord, or capturing it with a surround. Skipping a ply is allowed, but not three times in a row; if both sides skip twice in a row, the game is drawn. You also win if the opponent runs out of time or resigns.',
    },
    pieces: ['rL e1', 'gL e10', 'rC e7'],
    spotlight: ['e7', 'e8', 'e9', 'e10'],
    demo: [{ from: 'e7', to: 'e10' }],
  },
  {
    id: 'try',
    title: { vi: 'Thử sức!', en: 'Your turn!' },
    text: {
      vi: 'Đến lượt bạn. Hãy dùng Ngựa ăn Xe của đối phương: bấm vào Ngựa, rồi bấm vào ô có vòng đỏ.',
      en: 'Your turn: capture the enemy Chariot with your Horse. Tap the Horse, then the tile with the red ring.',
    },
    pieces: ['rL e1', 'gL e10', 'rH e3', 'gC g4'],
    task: { from: 'e3', to: 'g4', hint: { vi: 'Bấm vào Ngựa ở e3 trước.', en: 'Tap the Horse on e3 first.' } },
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
];
