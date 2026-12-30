// The help assistant: finds the prepared answer that fits a question best.
// Runs on the device (no cost, works offline); unanswered questions go to the form.

import type { PieceType } from '../../engine';
import type { Lang } from '../i18n';
import { PIECES } from '../rulesText';

export interface Faq {
  id: string;
  /**
   * Words and phrases that point to this answer, in Vietnamese (with accents) and English.
   * A question typed without accents matches them too.
   */
  keys: string[];
  /** Words so common that any more precise match wins ("How does the Kite kill?" is about the Kite). */
  general?: true;
  q: Record<Lang, string>;
  /** Short: see MAX_ANSWER. */
  a: Record<Lang, string>;
  /** Tutorial lesson that shows it on the board. */
  lesson?: string;
  /** Questions to offer next. */
  related?: string[];
}

/** Longest answer, in characters. */
export const MAX_ANSWER = 260;

const TOPICS: Faq[] = [
  {
    id: 'win',
    lesson: 'goal',
    keys: ['thắng', 'win', 'winning', 'chiến thắng', 'chiếu hết', 'checkmate', 'kết thúc', 'mục tiêu', 'goal', 'thua', 'lose'],
    q: { vi: 'Làm sao để thắng?', en: 'How do I win?' },
    a: {
      vi: 'Hạ được Chúa đối phương, hoặc bắt sống Chúa bằng vây. Chiếu bí thôi chưa đủ: phải ăn được Chúa. Bạn cũng thắng khi đối phương đầu hàng hoặc hết giờ cả ván.',
      en: 'Kill the enemy Lord, or capture it with a surround. Checkmate is not enough: the Lord must be taken. You also win if the opponent resigns or runs out of game time.',
    },
    related: ['surround', 'draw'],
  },
  {
    id: 'two-players',
    keys: ['cùng máy', 'một máy', 'hai người cùng máy', 'pass and play', 'same device', 'one device', 'xoay bàn', 'xoay bàn cờ', 'rotate', 'turn the board', 'flip'],
    q: { vi: 'Hai người chơi trên một máy thế nào?', en: 'How do two people play on one device?' },
    a: {
      vi: 'Ở menu, bấm “Hai người (cùng máy)”. Mục Bàn cờ cho chọn: đứng yên, hoặc xoay 180° sau mỗi nước để người sắp đi luôn thấy quân mình ở phía dưới. Rồi bấm “Vào trận”. Trong ván, nút Xoay bàn (mũi tên vòng) xoay bàn bất cứ lúc nào.',
      en: 'In the menu, press “Two players (one device)”. Under Board, choose whether it stays still or turns 180° after each move, so that the next player has their own pieces below. Then press “To battle”. The button with the round arrow turns it at any time.',
    },
    related: ['online', 'computer'],
  },
  {
    id: 'moves',
    general: true,
    lesson: 'ranks',
    keys: ['các quân', 'quân cờ', 'pieces', 'cách đi', 'how to move', 'đi thế nào', 'đi như thế nào', 'luật chơi', 'cách chơi', 'rules', 'how to play'],
    q: { vi: 'Các quân đi thế nào?', en: 'How do the pieces move?' },
    a: {
      vi: 'Mỗi quân có cách đi riêng: bạn hỏi tên từng quân, ví dụ “Ngựa đi thế nào”. Trong ván, bấm vào một quân để thấy mọi ô nó tới được: chấm đỏ nhạt cho quân Đỏ, xanh nhạt cho quân Xanh. Đi quân bằng cách kéo thả, hoặc bấm quân rồi bấm ô.',
      en: 'Each piece has its own move: ask me about one, like “How does the Horse move?” In a game, tap a piece to see every tile it can reach: light red dots for Red, light green for Green. Drag the piece, or tap it and then the tile.',
    },
    related: ['piece-H', 'piece-G', 'piece-K'],
  },
  {
    id: 'colors',
    lesson: 'kill',
    keys: ['chấm', 'dots', 'dot', 'màu', 'colour', 'color', 'orange', 'cam', 'yellow', 'vàng', 'dấu chấm than', 'exclamation'],
    q: { vi: 'Các chấm màu trên bàn cờ là gì?', en: 'What do the coloured dots mean?' },
    a: {
      vi: 'Đỏ nhạt hoặc xanh nhạt: ô quân đang chọn đi hoặc ăn được. Cam: phải hô HURRAH. Vàng: phải lộ Biệt kích. Dấu “!” đỏ: đi vào đó sẽ bị vây.',
      en: 'Light red or light green: where the selected piece can move or kill. Orange: needs a HURRAH. Yellow: needs a Ranger to be revealed. A red “!”: you would walk into a surround.',
    },
    related: ['charge', 'ranger', 'surround'],
  },
  {
    id: 'kill',
    general: true,
    lesson: 'kill',
    keys: ['ăn quân', 'ăn được', 'kill', 'killing', 'eat', 'take', 'hạ quân'],
    q: { vi: 'Ăn quân thế nào?', en: 'How do I kill a piece?' },
    a: {
      vi: 'Đi tới ô của quân địch: quân đó bị loại và quân bạn đứng vào chỗ nó. Pháo chỉ ăn khi bắn; Quân nhạc và Bồ câu không ăn quân; Gián điệp chỉ ăn được Gián điệp địch.',
      en: 'Move onto the enemy’s tile: it is removed and your piece takes its place. The Gun kills only by firing; the Band and the Pigeon never kill; the Spy kills only the enemy Spy.',
    },
    related: ['surround', 'collateral', 'tied'],
  },
  {
    id: 'first',
    lesson: 'ply',
    keys: ['đi trước', 'đi đầu', 'ai đi', 'moves first', 'goes first', 'first move', 'who starts', 'ply', 'mỗi lượt', 'một lượt'],
    q: { vi: 'Ai đi trước?', en: 'Who moves first?' },
    a: {
      vi: 'Đỏ đi trước, rồi hai bên thay phiên nhau, mỗi lần một nước.',
      en: 'Red moves first, then the sides take turns, one ply each.',
    },
    related: ['moves', 'draw'],
  },
  {
    id: 'jump',
    lesson: 'flyers',
    keys: ['nhảy qua', 'nhảy', 'bay qua', 'bị cản', 'bị chặn đường', 'jump', 'jump over', 'fly over', 'blocked by', 'in the way'],
    q: { vi: 'Quân nào nhảy qua được quân khác?', en: 'Which pieces can jump over others?' },
    a: {
      vi: 'Diều, Quân nhạc và Bồ câu bay qua được quân khác; Pháo chỉ bay khi bắn, qua đúng 1 quân. Voi thì đâm xuyên, hạ tối đa 2 quân trên đường. Các quân còn lại, kể cả Ngựa, bị cản khi có quân chắn đường.',
      en: 'The Kite, the Band and the Pigeon fly over others; the Gun only when it fires, over exactly 1 piece. The Elephant smashes through, killing up to 2. All others, the Horse included, are blocked by a piece in the way.',
    },
    related: ['piece-K', 'piece-G', 'piece-E'],
  },
  {
    id: 'river',
    lesson: 'river-law',
    keys: ['sông', 'qua sông', 'luật sông', 'river', 'river law', 'cross', 'crossing'],
    q: { vi: 'Luật Sông là gì?', en: 'What is the River Law?' },
    a: {
      vi: 'Xe, Ngựa, Pháo và Lính qua sông tốn 2 bước. Chỉ còn 1 bước thì vẫn qua được nếu ô bên kia trống. Lính và Pháo phải qua sông theo đường chéo; các quân khác không bị sông cản.',
      en: 'Chariots, Horses, Guns and Troops pay 2 steps to cross. With only 1 step left they may still cross to an empty tile. Troops and Guns must cross diagonally. Other pieces ignore the river.',
    },
    related: ['turning', 'piece-T', 'piece-G'],
  },
  {
    id: 'turning',
    lesson: 'crossing',
    keys: ['đổi hướng', 'rẽ', 'quẹo', 'turn direction', 'change direction', 'sau khi qua sông', 'after crossing'],
    q: { vi: 'Quân có được đổi hướng giữa chừng không?', en: 'Can a piece change direction while moving?' },
    a: {
      vi: 'Không, trừ Ngựa và Gián điệp. Riêng Lính và Pháo: nếu nước đi bắt đầu bằng bước chéo qua sông thì các bước sau được đi thẳng hoặc sang ngang; nếu đã đi thẳng tới bờ sông trong cùng nước thì qua sông phải đi thẳng tiếp.',
      en: 'No, except the Horse and the Spy. For Troops and Guns: if the move starts with the diagonal crossing, the next steps may go straight on or sideways; if the piece first moved up to the bank, it goes straight on after crossing.',
    },
    related: ['river', 'piece-H', 'piece-S'],
  },
  {
    id: 'stun',
    lesson: 'stunned',
    keys: ['choáng', 'stun', 'stunned', 'quân màu xám', 'grey', 'gray', 'không đi được', 'cannot move', 'can t move'],
    q: { vi: 'Choáng là gì?', en: 'What does stunned mean?' },
    a: {
      vi: 'Quân bị choáng chuyển màu xám và không đi được. Bị choáng vì nổ lan thì kéo dài một lượt đầy đủ; vì Gián điệp hoặc vây cách 3 ô thì kéo dài tới khi thế cờ đó thay đổi.',
      en: 'A stunned piece turns grey and cannot move. From collateral it lasts one full turn; from a Spy or a surround at 3 tiles it lasts until that situation changes.',
    },
    related: ['tied', 'collateral'],
  },
  {
    id: 'tied',
    lesson: 'tied',
    keys: ['trói', 'bị trói', 'còng', 'còng tay', 'tied', 'nút thắt', 'knot', 'handcuffs', 'không ăn được', 'cannot kill', 'can t kill'],
    q: { vi: 'Trói là gì?', en: 'What does tied mean?' },
    a: {
      vi: 'Quân bị trói (hình nút thắt) vẫn đi được nhưng không ăn quân được. Thường là do Gián điệp địch đứng cạnh, hoặc Quân nhạc địch đứng cạnh một quân chỉ có 1 bước.',
      en: 'A tied piece (the knot) can move but cannot kill. Usually an enemy Spy stands next to it, or an enemy Band next to a piece that has only 1 step.',
    },
    related: ['stun', 'piece-S', 'piece-B'],
  },
  {
    id: 'collateral',
    lesson: 'collateral',
    keys: ['nổ lan', 'bị nổ', 'vụ nổ', 'mảnh đạn', 'collateral', 'shrapnel', 'blast', 'explosion'],
    q: { vi: 'Nổ lan là gì?', en: 'What is collateral damage?' },
    a: {
      vi: 'Khi Pháo hoặc Diều ăn quân, các ô bên cạnh cũng bị trúng, cả ta lẫn địch: lính chết, quân khác choáng một lượt. Pháo trúng 3 ô hình quạt phía trước; Diều trúng ô ngay trước và ngay sau. Tường thành chặn được nổ lan.',
      en: 'When a Gun or a Kite kills, tiles nearby are hit too, friend or enemy: soldiers die, others are stunned for a turn. The Gun hits a fan of 3 tiles ahead, the Kite the tiles just before and after. Castle walls block it.',
    },
    related: ['piece-G', 'piece-K', 'stun'],
  },
  {
    id: 'surround',
    lesson: 'captured',
    keys: ['vây', 'bị vây', 'bao vây', 'surround', 'surrounded', 'surrounding', 'bắt sống', 'capture', 'captured'],
    q: { vi: 'Vây quân thế nào?', en: 'How does surrounding work?' },
    a: {
      vi: '4 quân đứng quanh một quân địch thành hình vuông, quân địch ở chính giữa, đường ở giữa trống. Hình vuông nghiêng cũng tính và không bị che chắn, nhưng không dùng được ở biên và góc. Cách 1 ô: bắt sống; 2 ô: tiêu diệt; 3 ô: choáng. Ở biên cần 3 quân, ở góc cần 2.',
      en: 'Four pieces around an enemy make a square with the enemy right in the middle and empty lines between. A tilted square counts too and cannot be blocked, but does not work on an edge or in a corner. 1 tile: captured; 2: destroyed; 3: stunned. On an edge 3 pieces are enough, in a corner 2.',
    },
    related: ['stun', 'win'],
  },
  {
    id: 'castle',
    general: true,
    lesson: 'castle',
    keys: ['thành', 'tường', 'tường thành', 'castle', 'wall', 'walls'],
    q: { vi: 'Thành dùng để làm gì?', en: 'What is the castle for?' },
    a: {
      vi: 'Thành là 9 ô trong khung đỏ hoặc xanh. Chúa không bao giờ ra khỏi thành, Quân sư lúc đầu cũng vậy. Tường thành chặn nổ lan của Pháo và Diều.',
      en: 'The castle is the 9 tiles inside the red or green outline. The Lord never leaves it, nor does the Advisor at first. Its walls block the collateral of Guns and Kites.',
    },
    related: ['piece-L', 'piece-A', 'collateral'],
  },
  {
    id: 'swap',
    lesson: 'swap',
    keys: ['đổi chỗ', 'swap', 'switch places', 'nhập thành', 'castling'],
    q: { vi: 'Chúa đổi chỗ với Quân sư thế nào?', en: 'How do the Lord and the Advisor swap?' },
    a: {
      vi: 'Khi đứng cạnh nhau (kể cả chéo), Chúa và Quân sư được đổi chỗ. Không được đổi hai nước liên tiếp, và không được đổi khi cả hai cùng bị choáng.',
      en: 'When they stand next to each other, corners included, the Lord and the Advisor may swap places. Not on two plies in a row, and not while both are stunned.',
    },
    related: ['piece-L', 'piece-A'],
  },
  {
    id: 'deploy',
    lesson: 'dais',
    keys: ['thả quân', 'thả', 'hậu cứ', 'ngoài bàn', 'deploy', 'deploying', 'dais', 'bench', 'place', 'waiting piece', 'đưa quân vào'],
    q: { vi: 'Thả quân từ ngoài vào bàn thế nào?', en: 'How do I place a waiting piece on the board?' },
    a: {
      vi: 'Bấm vào quân ở hậu cứ của bạn rồi bấm ô muốn thả. Quân nhạc: 4 hàng phía nhà, Bồ câu: 6 hàng, Gián điệp: 8 hàng. Thả quân là hết một nước.',
      en: 'Tap the piece on your dais, then the tile. Band: your 4 nearest rows, Pigeon: 6, Spy: 8. Placing a piece uses the whole ply.',
    },
    related: ['piece-B', 'piece-P', 'piece-S'],
  },
  {
    id: 'charge',
    lesson: 'hurrah',
    keys: ['xung phong', 'hurrah là gì', 'charge', 'charges', 'thêm bước', 'extra step', 'what is hurrah', 'hurrah'],
    q: { vi: 'HURRAH (xung phong) dùng thế nào?', en: 'How does HURRAH (a charge) work?' },
    a: {
      vi: 'Mỗi bên có 3 lượt. Bấm HURRAH! hoặc chọn một Lính, bấm chấm cam rồi hét thật to “HURRAAAH!!” vào micro: Lính thêm 1 bước. Hét 3 lần liền thì thêm 2 bước. Hét chưa đạt vẫn mất lượt.',
      en: 'Each side has 3 charges. Press HURRAH! or select a Troop, tap an orange dot and shout “HURRAH!!” into the microphone: the Troop gets 1 extra step. Shout three times for 2. A weak shout still uses one up.',
    },
    related: ['hurrah', 'piece-T'],
  },
  {
    id: 'hurrah',
    keys: ['mic', 'micro', 'microphone', 'không nhận tiếng', 'dbfs', 'decibel', 'to bao nhiêu', 'how loud', 'hô không được', 'chưa chạy', 'không chạy', 'hét', 'thì thầm', 'whisper', 'does not hear', 'doesn t hear', 'not working'],
    q: { vi: 'Micro không nhận tiếng hô HURRAH?', en: 'HURRAH does not hear me?' },
    a: {
      vi: 'Cho phép trình duyệt dùng micro khi được hỏi, rồi hét thật to, kéo dài một chút, tới mức −10 dBFS. Thì thầm, gõ hay thổi vào micro không được tính. Mục “Thử micro” ở trang này cho biết máy bạn đạt tới đâu. Không có micro thì không hô được.',
      en: 'Allow the microphone when the browser asks, then really shout, held for a moment, up to −10 dBFS. Whispering, tapping or blowing does not count. “Test microphone” on this page shows what your device reaches. Without a microphone it always fails.',
    },
    related: ['charge'],
  },
  {
    id: 'ranger',
    lesson: 'ranger',
    keys: ['biệt kích', 'ranger', 'rangers', 'phù hiệu', 'insignia', 'lộ diện', 'reveal'],
    q: { vi: 'Biệt kích là gì?', en: 'What is a Ranger?' },
    a: {
      vi: 'Đầu ván, Đỏ bí mật chọn 2 Lính, Xanh chọn 3 Lính làm Biệt kích (chấm vàng chỉ bạn thấy). Khi lộ diện, Biệt kích đi được cả chéo và qua sông chỉ tốn 1 bước. Ô màu vàng là ô phải lộ diện mới đi được.',
      en: 'Before the game Red secretly picks 2 Troops and Green 3 (a yellow dot only you can see). Once revealed, a Ranger may also move diagonally and crosses the river for 1 step. Yellow tiles need a reveal.',
    },
    related: ['piece-T', 'charge'],
  },
  {
    id: 'veteran',
    lesson: 'veteran',
    keys: ['cựu binh', 'veteran', 'đi lùi', 'lính lùi', 'move back', 'go back', 'backward', 'hàng cuối', 'last row'],
    q: { vi: 'Lính có được đi lùi không?', en: 'Can a Troop move back?' },
    a: {
      vi: 'Không, cho tới khi nó tới hàng cuối của địch. Lúc đó nó thành cựu binh và được đi lùi.',
      en: 'Not until it reaches the enemy’s last row. Then it becomes a veteran and may move back.',
    },
    related: ['piece-T', 'ranger'],
  },
  {
    id: 'sacrifice',
    lesson: 'sacrifice',
    keys: ['hiến tế', 'hiến', 'sacrifice', 'hồi sinh', 'resurrect', 'revive', 'bring back', 'sống lại', 'số mạng', 'mấy mạng', 'lives'],
    q: { vi: 'Hiến tế dùng thế nào?', en: 'How does Sacrifice work?' },
    a: {
      vi: 'Khi còn Diều hoặc Bồ câu và tổng số quân còn sống dưới 10, nút Hiến tế sáng lên; kéo Diều hoặc Bồ câu vào nghĩa địa cũng được. Lính 1 mạng, sĩ quan 2, chỉ huy 3; số mạng nhận lại = số mạng hiến − 1. Đối phương chọn trước: quân nào trở lại, hoặc đặt ở ô nào.',
      en: 'With a Kite or a Pigeon and fewer than 10 pieces alive in all, the Sacrifice button lights up. Soldier 1 life, officer 2, commander 3; lives back = lives given − 1. The opponent chooses first: which pieces return, or on which tiles.',
    },
    related: ['piece-K', 'piece-P'],
  },
  {
    id: 'draw',
    lesson: 'skip',
    keys: ['hoà', 'draw', 'drawn', 'tie game', 'bỏ lượt', 'skip', 'pass', 'xin hoà', 'stalemate'],
    q: { vi: 'Khi nào thì hoà? Có được bỏ lượt không?', en: 'When is it a draw? Can I skip?' },
    a: {
      vi: 'Được bỏ lượt, nhưng không quá 2 lần liên tiếp. Cả hai bên cùng bỏ 2 lần liên tiếp thì hoà. Khi chơi online còn có nút “Xin hoà”.',
      en: 'You may skip, but not three times in a row. If both sides skip twice in a row, it is a draw. Online there is also an “Offer draw” button.',
    },
    related: ['win', 'time'],
  },
  {
    id: 'beginner',
    keys: ['nhập môn', 'cơ bản', 'người mới', 'mới chơi', 'bắt đầu', 'i am new', 'start', 'beginner', 'basic', 'newbie', 'new player', 'bắt đầu từ đâu', 'cờ tướng', 'xiangqi', 'dễ hơn'],
    q: { vi: 'Mới chơi thì bắt đầu từ đâu?', en: 'I am new: where do I start?' },
    a: {
      vi: 'Xem Hướng dẫn chơi từng bước, rồi ở menu bấm “Chơi với máy”, chọn độ khó Dễ và chế độ Nhập môn. Nhập môn ít quân hơn: không có Gián điệp, Quân nhạc, Bồ câu, Biệt kích và Hiến tế.',
      en: 'Go through the step-by-step tutorial, then press the button to play the computer in the menu and choose the level Easy and the mode Beginner. Beginner has fewer pieces: no Spy, Band, Pigeon, Rangers or sacrifice.',
    },
    related: ['moves', 'computer'],
  },
  {
    id: 'computer',
    keys: ['với máy', 'máy tính', 'máy đánh', 'computer', 'bot', 'the ai', 'vs ai', 'mức độ', 'level', 'difficulty', 'khó', 'dễ', 'cao thủ', 'gợi ý', 'hint', 'đi lại', 'undo'],
    q: { vi: 'Chơi với máy: mức độ, gợi ý, đi lại?', en: 'Playing the computer: levels, hints, undo?' },
    a: {
      vi: 'Ở menu, bấm “Chơi với máy”, chọn phe và độ khó (Dễ, Thường, Khó, Cao thủ), rồi bấm “Vào trận”. Trong ván có nút Gợi ý và Đi lại. Ván online không có hai nút này.',
      en: 'In the menu, press the button to play the computer, pick your side and a level (Easy, Normal, Hard, Expert), then press “To battle”. The game has Hint and Undo buttons. Online games have neither.',
    },
    related: ['beginner', 'puzzle'],
  },
  {
    id: 'puzzle',
    keys: ['câu đố', 'đố hôm nay', 'giải đố', 'puzzle', 'puzzles', 'chuỗi ngày', 'streak'],
    q: { vi: 'Đố hôm nay là gì?', en: 'What is the daily puzzle?' },
    a: {
      vi: 'Mỗi ngày một thế cờ mới, lúc 0 giờ Việt Nam: tìm nước đi đúng. Giải nhiều ngày liên tiếp để giữ chuỗi. Trong đó còn có các bài luyện tập khác.',
      en: 'One new position every day at midnight, Vietnam time: find the right move. Solve it on consecutive days to keep your streak. There are practice puzzles too.',
    },
    related: ['computer'],
  },
  {
    id: 'review',
    keys: ['máy chấm', 'chấm ván', 'phân tích', 'nước hớ', 'sai', 'sai ở đâu', 'sai chỗ nào', 'sai lầm', 'độ chính xác', 'đánh hay hơn', 'giỏi hơn', 'tiến bộ', 'review', 'analysis', 'analyse', 'analyze', 'mistake', 'blunder', 'accuracy', 'improve'],
    q: { vi: 'Làm sao biết tôi sai ở đâu?', en: 'How do I find my mistakes?' },
    a: {
      vi: 'Hết ván, bấm “Máy chấm ván này”. Máy xem từng nước, đánh dấu ? (hớ) và ?? (sai lầm lớn), chỉ nước tốt hơn. Bạn có thể thử lại nước đó với máy. Ván cũ: mở ở “Ván đã chơi”.',
      en: 'After a game, press “Review this game”. The computer goes over every move, marks mistakes (?) and blunders (??) and shows what was better. Old games: “Played games”.',
    },
  },
  {
    id: 'record',
    keys: ['biên bản', 'ghi lại', 'lưu', 'lưu ván', 'in biên bản', 'in ra', 'ván đã chơi', 'xem lại', 'record', 'recorded', 'score sheet', 'notation', 'print', 'save', 'saved games', 'replay', 'ký hiệu'],
    q: { vi: 'Xem lại và in biên bản ở đâu?', en: 'Where can I replay and print my games?' },
    a: {
      vi: 'Trong ván, bảng “Biên bản” ghi mọi nước, có nút Sao chép, Tải về và In. Ván chơi trên máy này nằm ở menu → “Ván đã chơi”. Ván online: Hồ sơ → Lịch sử → Xem lại.',
      en: 'During a game the “Moves” list records every ply, with Copy, Download and Print. Games on this device are under menu → “Played games”. Online games: Profile → History → Replay.',
    },
    related: ['online'],
  },
  {
    id: 'online',
    keys: ['online', 'bạn bè', 'friend', 'friends', 'với bạn', 'hai người', 'two players', 'mời', 'invite', 'phòng', 'room', 'link'],
    q: { vi: 'Chơi online với bạn bè thế nào?', en: 'How do I play a friend online?' },
    a: {
      vi: 'Chơi online → Chơi ngay (không cần tài khoản) hoặc đăng nhập → Tạo phòng mời bạn → Chép link gửi cho bạn. Bạn bè mở link, bấm Chơi ngay là vào ván.',
      en: 'Play online → Play now (no account needed) or sign in → Invite a friend → Copy link and send it. Your friend opens the link and taps Play now.',
    },
    related: ['guest', 'time', 'slow'],
  },
  {
    id: 'guest',
    keys: ['khách', 'tài khoản', 'đăng ký', 'account', 'guest', 'sign up', 'signup', 'register', 'without account'],
    q: { vi: 'Có cần tài khoản không?', en: 'Do I need an account?' },
    a: {
      vi: 'Không. Bấm Chơi ngay để chơi online bằng tên khách, không tính xếp hạng. Khi đăng ký, bạn chọn được tên, chơi tính điểm, kết bạn và nhắn tin; các ván đã chơi vẫn được giữ.',
      en: 'No. Tap Play now to play online under a guest name, unrated. Sign up to choose a name, play rated games, add friends and send messages; you keep your games.',
    },
    related: ['online', 'password'],
  },
  {
    id: 'notify',
    keys: ['thông báo', 'nhắc', 'báo khi tới lượt', 'tới lượt', 'notification', 'notifications', 'notify', 'reminder', 'remind', 'my move', 'tell me'],
    q: { vi: 'App có báo khi tới lượt tôi không?', en: 'Can the app tell me when it is my move?' },
    a: {
      vi: 'Có, với ván đánh chậm. Vào Chơi online → mục “Ván của bạn” → bật “Báo cho tôi khi tới lượt”. Trên iPhone/iPad phải cài app vào Màn hình chính trước.',
      en: 'Yes, in slow games. Go to Play online → “Your games” → switch on “Tell me when it is my move”. On iPhone/iPad, add the app to the Home Screen first.',
    },
    related: ['slow'],
  },
  {
    id: 'slow',
    keys: ['đánh chậm', 'slow', 'correspondence', '1 ngày', '3 ngày', 'per day', 'days per move'],
    q: { vi: 'Đánh chậm là gì?', en: 'What are slow games?' },
    a: {
      vi: 'Ván online có 1 hoặc 3 ngày cho mỗi nước. Bạn đi một nước rồi có thể thoát; ván nằm ở “Ván của bạn” và chờ đối thủ.',
      en: 'Online games with 1 or 3 days per move. Make your move and leave; the game waits under “Your games”.',
    },
    related: ['online', 'time'],
  },
  {
    id: 'rating',
    keys: ['điểm', 'xếp hạng', 'rating', 'rated', 'rank', 'ranking', 'glicko', 'elo'],
    q: { vi: 'Điểm xếp hạng tính thế nào?', en: 'How is the rating calculated?' },
    a: {
      vi: 'Điểm bắt đầu từ 1500, theo công thức Glicko-2: lúc đầu lên xuống nhiều, về sau ổn định dần. Chỉ ván có xếp hạng mới đổi điểm. Ván thách đấu được nhân đôi.',
      en: 'You start at 1500 (Glicko-2): it moves a lot at first, then settles. Only rated games change it. Challenges count double.',
    },
    related: ['guest', 'online'],
  },
  {
    id: 'time',
    keys: ['thời gian', 'đồng hồ', 'clock', 'time', 'timer', 'hết giờ', 'timeout', 'bao lâu', 'how long', 'phút', 'giây'],
    q: { vi: 'Thời gian và hết giờ?', en: 'Time controls and timeouts?' },
    a: {
      vi: 'Cả ván: 5, 10 hoặc 15 phút; hết giờ là thua. Mỗi nước: 15 hoặc 30 giây; hết giờ thì nước đó bị bỏ lượt. Còn có đánh chậm: 1 hoặc 3 ngày mỗi nước.',
      en: 'Whole game: 5, 10 or 15 minutes; run out and you lose. Per move: 15 or 30 seconds; run out and that ply is skipped. There are also slow games: 1 or 3 days per move.',
    },
    related: ['slow', 'draw'],
  },
  {
    id: 'language',
    keys: ['ngôn ngữ', 'tiếng việt', 'tiếng anh', 'language', 'english', 'vietnamese', 'dịch', 'translate', 'biểu tượng', 'icon', 'icons', 'symbols', 'bộ quân'],
    q: { vi: 'Đổi ngôn ngữ hoặc bộ biểu tượng quân?', en: 'Change the language or the piece symbols?' },
    a: {
      vi: 'Đổi ngôn ngữ ở góc trên của menu chính. Bộ biểu tượng của từng phe nằm trong “Tuỳ chọn”, cũng ở menu.',
      en: 'Change the language at the top of the main menu. The symbol set of each side is under “Options”, also in the menu.',
    },
    related: ['colors'],
  },
  {
    id: 'sound',
    keys: ['âm thanh', 'tiếng động', 'không nghe', 'không có tiếng', 'tắt tiếng', 'sound', 'sounds', 'volume', 'mute', 'silent'],
    q: { vi: 'Bật, tắt âm thanh ở đâu?', en: 'Where do I turn the sound on or off?' },
    a: {
      vi: 'Trong ván, bấm nút hình cái loa. Nếu vẫn không nghe, kiểm tra âm lượng và chế độ im lặng của máy.',
      en: 'In a game, press the loudspeaker button. If you still hear nothing, check the volume and silent mode of your device.',
    },
    related: ['hurrah'],
  },
  {
    id: 'disconnect',
    keys: ['mất kết nối', 'rớt mạng', 'mất mạng', 'mất mạng internet', 'thoát ra', 'lỡ thoát', 'vào lại', 'disconnect', 'disconnected', 'connection', 'the connection', 'lost connection', 'lose the connection', 'rejoin', 'come back'],
    q: { vi: 'Rớt mạng hoặc lỡ thoát giữa ván online thì sao?', en: 'What if I lose the connection in an online game?' },
    a: {
      vi: 'Ván vẫn được giữ. Mở lại app → Chơi online → “Ván của bạn” → Mở để chơi tiếp. Đồng hồ của bạn vẫn chạy trong lúc đó.',
      en: 'The game is kept. Open the app again → Play online → “Your games” → Open. Your clock keeps running meanwhile.',
    },
    related: ['time', 'slow'],
  },
  {
    id: 'install',
    keys: ['cài', 'cài đặt', 'cài app', 'tải', 'tải app', 'ứng dụng', 'màn hình chính', 'offline', 'ngoại tuyến', 'không có mạng', 'install', 'home screen', 'download', 'iphone', 'android', 'internet'],
    q: { vi: 'Cài lên điện thoại / chơi không cần mạng?', en: 'Install it on my phone / play offline?' },
    a: {
      vi: 'Android và máy tính (Chrome, Edge): bấm “Cài ứng dụng” ở menu. iPhone/iPad: mở bằng Safari, bấm Chia sẻ → “Thêm vào MH chính”. Cài xong chơi được cả khi không có mạng, trừ chơi online.',
      en: 'Android or a computer (Chrome, Edge): press “Install the app” in the menu. iPhone/iPad: open it in Safari, tap Share → “Add to Home Screen”. Once installed it works offline, except online play.',
    },
    related: ['online'],
  },
  {
    id: 'password',
    keys: ['mật khẩu', 'password', 'quên', 'forgot', 'đăng nhập', 'login', 'log in', 'sign in'],
    q: { vi: 'Quên mật khẩu?', en: 'Forgot your password?' },
    a: {
      vi: 'Ở màn hình đăng nhập, nhập email rồi bấm Quên mật khẩu. Email đặt lại có thể nằm trong mục Spam.',
      en: 'On the sign-in screen, type your email and tap Forgot password. The reset email may land in Spam.',
    },
    related: ['guest'],
  },
  {
    id: 'profile',
    keys: ['hồ sơ', 'profile', 'ảnh đại diện', 'avatar', 'quốc gia', 'country', 'giới thiệu', 'bio', 'đổi tên', 'username'],
    q: { vi: 'Đổi ảnh đại diện, quốc gia, giới thiệu?', en: 'Change my avatar, country, bio?' },
    a: {
      vi: 'Chơi online → Hồ sơ → Sửa hồ sơ. Giới thiệu tối đa 20 từ. Quốc gia chỉ chọn được một lần.',
      en: 'Play online → Profile → Edit profile. The bio holds up to 20 words. The country can be set only once.',
    },
    related: ['guest'],
  },
  {
    id: 'report',
    keys: ['báo cáo', 'report', 'gian lận', 'cheat', 'cheater', 'cheating', 'chửi', 'quấy rối', 'harass', 'chặn', 'block someone', 'block a player', 'block player', 'block him', 'block her'],
    q: { vi: 'Báo cáo hoặc chặn người chơi xấu?', en: 'Report or block a player?' },
    a: {
      vi: 'Mở hồ sơ người đó → Báo cáo, chọn lý do và lúc xảy ra. Bấm Chặn thì người đó không nhắn tin, kết bạn hay thách đấu bạn được nữa.',
      en: 'Open their profile → Report, and say why and when. Block stops them from messaging, befriending or challenging you.',
    },
  },
  {
    id: 'premium',
    keys: ['trả phí', 'premium', 'silver', 'pearl', 'gold', 'nâng cấp', 'upgrade', 'paid', 'tiers', 'mua', 'buy', 'giá bao nhiêu', 'price', 'miễn phí', 'mất tiền', 'tốn tiền', 'tiền', 'free', 'money', 'cost'],
    q: { vi: 'Có gói trả phí không?', en: 'Are there paid tiers?' },
    a: {
      vi: 'Các gói trả phí đang được chuẩn bị. Hiện tại app miễn phí.',
      en: 'Paid tiers are being prepared. For now the app is free.',
    },
  },
];

/** One answer per piece. Rangers have their own entry above. */
const PIECE_FAQ: Record<PieceType, Pick<Faq, 'keys' | 'a' | 'lesson' | 'related'>> = {
  L: {
    keys: ['chúa', 'vua', 'tướng', 'lord', 'king'],
    a: {
      vi: 'Đi 1 ô dọc hoặc ngang, không bao giờ ra khỏi thành. Đứng cạnh Quân sư thì được đổi chỗ. Mất Chúa là thua.',
      en: '1 tile up, down or sideways, never out of its castle. Next to the Advisor it may swap places. Lose the Lord and you lose the game.',
    },
    lesson: 'lord',
    related: ['swap', 'win'],
  },
  A: {
    keys: ['quân sư', 'sĩ', 'advisor', 'hoá thân', 'biến hình', 'morph', 'promote', 'promotion'],
    a: {
      vi: 'Đi chéo 1 ô trong thành. Khi bạn đã mất 1 Xe, 1 Ngựa, 1 Pháo và 3 quân đặc biệt (Thống chế, Diều, Voi, Gián điệp, Quân nhạc, Bồ câu), nó đi chéo 1–2 ô và được ra ngoài. Vào thành địch, nó hoá được thành quân khác, trừ Chúa.',
      en: '1 tile diagonally, inside the castle. Once you have lost a Chariot, a Horse, a Gun and 3 special pieces (Marshall, Kite, Elephant, Spy, Band, Pigeon), it moves 1–2 tiles and may leave. In the enemy castle it can turn into any piece but the Lord.',
    },
    lesson: 'advisor',
    related: ['swap', 'castle'],
  },
  M: {
    keys: ['thống chế', 'marshall', 'marshal'],
    a: {
      vi: 'Đi 1–2 ô theo đường thẳng, về bất kỳ hướng nào.',
      en: '1 or 2 tiles in a straight line, in any direction.',
    },
    lesson: 'marshall',
    related: ['moves'],
  },
  C: {
    keys: ['xe', 'chariot', 'rook'],
    a: {
      vi: 'Đi dọc hoặc ngang, từ 1 đến 7 bước. Gặp quân chắn đường thì dừng. Qua sông tốn 2 bước.',
      en: 'Up, down or sideways, 1 to 7 steps. A piece in the way blocks it. Crossing the river costs 2 steps.',
    },
    lesson: 'chariot',
    related: ['river'],
  },
  H: {
    keys: ['ngựa', 'mã', 'horse', 'knight'],
    a: {
      vi: 'Đi 2 bước: chéo rồi thẳng. Hoặc 3 bước: chéo, thẳng, chéo. Có quân chắn đường là bị cản. Qua sông tốn 2 bước.',
      en: '2 steps: diagonal, then straight. Or 3 steps: diagonal, straight, diagonal. A piece in the way blocks it. Crossing the river costs 2 steps.',
    },
    lesson: 'horse',
    related: ['river', 'turning'],
  },
  E: {
    keys: ['voi', 'tượng', 'elephant', 'xuyên phá', 'piercing', 'pierce'],
    a: {
      vi: 'Đi chéo 1–3 ô, hoặc 1 ô tiến hay ngang. Nó đâm xuyên: hạ tối đa 2 quân trên đường đi (quân cuối phải là quân địch) rồi dừng ở ô nào sau đó cũng được.',
      en: '1–3 tiles diagonally, or 1 tile forward or sideways. It smashes through: up to 2 pieces on its path die (the last must be an enemy), and it may stop on any tile after that.',
    },
    lesson: 'elephant',
    related: ['kill'],
  },
  G: {
    keys: ['pháo', 'súng', 'gun', 'cannon', 'bắn', 'fire', 'shoot'],
    a: {
      vi: 'Đi dọc hoặc ngang 1–3 bước, không ăn quân; qua sông phải đi chéo. Bắn thì bay 2–9 ô, qua đúng 1 quân, để hạ một quân địch. Mảnh đạn trúng thêm 3 ô phía trước.',
      en: 'Up, down or sideways 1–3 steps, without killing; it crosses the river diagonally. To fire, it flies 2–9 tiles over exactly 1 piece and kills an enemy. The blast also hits 3 tiles ahead.',
    },
    lesson: 'gun',
    related: ['collateral', 'river'],
  },
  K: {
    keys: ['diều', 'kite'],
    a: {
      vi: 'Nhìn thẳng tới một quân ta không bị choáng, đếm xem cách mấy ô, rồi bay đúng bấy nhiêu ô theo một hướng khác. Nó bay qua được mọi quân. Khi ăn quân, ô ngay trước và ngay sau cũng bị trúng.',
      en: 'Look along a clear line to a friend that is not stunned and count the tiles. The Kite flies exactly that far in another direction, over any piece. When it kills, the tiles just before and after are hit too.',
    },
    lesson: 'kite',
    related: ['collateral', 'sacrifice'],
  },
  S: {
    keys: ['gián điệp', 'spy', 'tàng hình', 'invisible', 'phá hoại', 'sabotage'],
    a: {
      vi: 'Đi chéo 2–3 bước và phải rẽ ít nhất 1 lần. Chỉ ăn được Gián điệp địch. Trên đất địch nó tàng hình và phá hoại quân địch đứng cạnh. Nó được thả từ ngoài vào, trong 8 hàng phía nhà.',
      en: '2–3 diagonal steps, with at least one turn. It kills only the enemy Spy. On enemy soil it is invisible and sabotages the enemies next to it. You place it from outside, on your 8 nearest rows.',
    },
    lesson: 'zigzag',
    related: ['deploy', 'tied'],
  },
  B: {
    keys: ['quân nhạc', 'nhạc', 'kèn', 'band', 'cổ vũ', 'morale', 'boost', 'nản'],
    a: {
      vi: 'Bay tới ô cách đúng 2 ô, theo mọi hướng, không ăn quân. Quân ta đứng cạnh được thêm 1 bước, quân địch đứng cạnh bị bớt 1. Thả từ ngoài vào, trong 4 hàng phía nhà.',
      en: 'Flies to a tile exactly 2 away, in any direction, and never kills. Friends next to it get 1 more step, enemies 1 less. You place it from outside, on your 4 nearest rows.',
    },
    lesson: 'band-fly',
    related: ['deploy', 'tied'],
  },
  P: {
    keys: ['bồ câu', 'chim', 'pigeon', 'bird', 'chuyển phát nhanh', 'express'],
    a: {
      vi: 'Bay theo đường thẳng qua ít nhất 1 quân, đáp xuống cạnh một quân ta; không ăn quân. Quân ta đó có thể bay ngay quãng đường y như vậy theo chiều ngược lại. Thả từ ngoài vào, trong 6 hàng phía nhà.',
      en: 'Flies in a line over at least 1 piece and lands next to a friend; it never kills. That friend may at once fly the same distance the opposite way. You place it from outside, on your 6 nearest rows.',
    },
    lesson: 'pigeon-fly',
    related: ['deploy', 'sacrifice'],
  },
  T: {
    keys: ['lính', 'con tốt', 'troop', 'troops', 'pawn', 'soldier', 'soldiers'],
    a: {
      vi: 'Tiến 1 ô mỗi nước. Sang đất địch thì đi ngang được. Qua sông phải đi chéo. HURRAH cho nó thêm bước.',
      en: '1 tile forward. On enemy soil it may also go sideways. It crosses the river diagonally. A HURRAH gives it extra steps.',
    },
    lesson: 'troop',
    related: ['charge', 'ranger', 'veteran'],
  },
};

/** Topics first: on a tie "Why is my Horse stunned?" is about being stunned. */
export const FAQ: Faq[] = [
  ...TOPICS,
  ...PIECES.filter((p) => p.t !== 'R').map((p): Faq => {
    const { keys, a, lesson, related } = PIECE_FAQ[p.t as PieceType];
    const name = (l: Lang) => p[l][0].replace(/ \{.*/, '');
    return {
      id: `piece-${p.t}`,
      keys,
      lesson,
      related,
      q: { vi: `${name('vi')} đi thế nào?`, en: `How does the ${name('en')} move?` },
      a,
    };
  }),
];

export const faqById = (id: string): Faq | undefined => FAQ.find((f) => f.id === id);

const ACCENTS = /[\u0300-\u036f]/g;
const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;
const plain = (w: string) => w.normalize('NFD').replace(ACCENTS, '').replace(/đ/g, 'd');
/** One spelling per word: the tone goes to the end, so "hoà" and "hòa" are the same. */
const canon = (w: string) => {
  const d = w.normalize('NFD');
  return d.replace(TONES, '') + (d.match(TONES) ?? []).join('');
};
const words = (s: string) => (s.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((w) => ({ canon: canon(w), plain: plain(w) }));
type Word = ReturnType<typeof words>[number];

/** The same word, or typed without its accents. */
const same = (typed: Word, key: Word) => typed.canon === key.canon || (typed.canon === typed.plain && typed.plain === key.plain);

/** One letter wrong, missing, extra, or two swapped. */
function typo(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

const KEYS = FAQ.map((f) => f.keys.map(words));

/** How well a question's words fit one key: 2 per word, 3 per word of a phrase, 1 for a likely typo. */
function fit(q: Word[], key: Word[]): number {
  for (let i = 0; i + key.length <= q.length; i++) if (key.every((k, j) => same(q[i + j], k))) return key.length === 1 ? 2 : 3 * key.length;
  const [k] = key;
  return key.length === 1 && k.plain.length >= 5 && q.some((w) => w.plain.length >= 4 && w.plain[0] === k.plain[0] && typo(w.plain, k.plain)) ? 1 : 0;
}

/** The answers that fit a question, best first. */
export function search(question: string): { faq: Faq; score: number }[] {
  const q = words(question);
  return FAQ.map((faq, i) => {
    const score = KEYS[i].reduce((n, k) => n + fit(q, k), 0);
    return { faq, score: faq.general ? Math.min(score, 1 + score / 100) : score };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Best answer to a question (null when nothing fits) and what to offer next. */
export function answer(question: string): { faq: Faq | null; next: Faq[] } {
  const found = search(question);
  const faq = found[0]?.faq ?? null;
  const also = found.slice(1).filter((r) => r.score >= 2).map((r) => r.faq);
  return { faq, next: [...new Set([...also, ...related(faq)])].filter((f) => f !== faq).slice(0, 3) };
}

export const related = (faq: Faq | null): Faq[] => (faq?.related ?? []).flatMap((id) => faqById(id) ?? []);

/** Shown before anything is asked, by subject. */
export const SUGGESTED: { title: Record<Lang, string>; ids: string[] }[] = [
  { title: { vi: 'Luật chơi', en: 'Rules' }, ids: ['win', 'moves', 'river', 'surround', 'charge', 'ranger', 'sacrifice', 'draw'] },
  { title: { vi: 'Trong app', en: 'The app' }, ids: ['beginner', 'online', 'guest', 'computer', 'hurrah', 'record', 'install'] },
];
