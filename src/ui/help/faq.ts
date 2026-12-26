// FAQ assistant: matches a question against keywords and returns the best answer.
// Runs on the device (no cost, works offline); unanswered questions go to the form.

import type { Lang } from '../i18n';

export interface Faq {
  id: string;
  /** Keywords without diacritics, lower case (Vietnamese and English). */
  keys: string[];
  q: Record<Lang, string>;
  a: Record<Lang, string>;
}

export const FAQ: Faq[] = [
  {
    id: 'win',
    keys: ['thang', 'win', 'chien thang', 'ket thuc', 'end', 'lord'],
    q: { vi: 'Làm sao để thắng?', en: 'How do I win?' },
    a: {
      vi: 'Bạn thắng khi hạ được Chúa đối phương, hoặc bắt sống Chúa bằng vây. Đối phương đầu hàng hoặc hết giờ cũng tính là bạn thắng.',
      en: 'Kill the enemy Lord, or capture it with a surround. You also win if the opponent resigns or runs out of time.',
    },
  },
  {
    id: 'moves',
    keys: ['di', 'move', 'nuoc di', 'cach di', 'quan', 'piece', 'ngua', 'xe', 'phao', 'voi', 'dieu', 'horse', 'chariot', 'gun', 'kite', 'elephant'],
    q: { vi: 'Các quân đi thế nào?', en: 'How do the pieces move?' },
    a: {
      vi: 'Mỗi quân có cách đi riêng. Cách nhanh nhất là xem phần Hướng dẫn chơi từng bước: mỗi quân đều có hoạt cảnh. Trong ván, bấm vào một quân để thấy các ô nó đi được và ăn được: chấm đỏ nhạt cho quân Đỏ, xanh nhạt cho quân Xanh.',
      en: 'Each piece moves differently. The step-by-step tutorial animates every piece. In a game, tap a piece to see every tile it can move to or kill on: light red dots for Red, light green for Green.',
    },
  },
  {
    id: 'river',
    keys: ['song', 'river', 'qua song', 'cross'],
    q: { vi: 'Luật Sông là gì?', en: 'What is the River Law?' },
    a: {
      vi: 'Xe, Ngựa, Pháo và Lính qua sông tốn 2 bước. Nếu chỉ còn 1 bước ở bờ sông, quân vẫn qua được nếu ô bên kia trống (nhưng không ăn quân được). Lính và Pháo phải đi chéo khi qua sông. Nếu nước đi bắt đầu ngay bằng bước chéo qua sông, các bước còn lại được đi thẳng hoặc rẽ ngang; còn nếu đã đi thẳng tới bờ sông trong cùng nước đó thì qua sông phải đi thẳng tiếp, không được đổi hướng.',
      en: 'Chariots, Horses, Guns and Troops pay 2 steps to cross. With 1 step left at the bank they can still cross onto a vacant tile (without capturing). Troops and Guns must cross diagonally. If the move starts with that diagonal step, the remaining steps may go straight on or to the side; a piece that already moved up to the bank in the same move must go straight on after crossing.',
    },
  },
  {
    id: 'hurrah',
    keys: ['hurrah', 'ho', 'mic', 'micro', 'microphone', 'xung phong', 'charge', 'am thanh'],
    q: { vi: 'HURRAH không nhận tiếng / micro không chạy?', en: 'HURRAH does not hear me / microphone not working?' },
    a: {
      vi: 'Hãy dùng trang co-ta-65320.web.app (không dùng link xem thử), cho phép trình duyệt dùng micro khi được hỏi, rồi hô thật to và gần micro. Ô màu cam khi chọn Lính là ô cần hô HURRAH. Nếu thiết bị không có micro hoặc bạn không cho phép, tiếng hô tính là −99 dBFS (thất bại, mất lượt xung phong); app sẽ cảnh báo trước khi bắt đầu để bạn có thể huỷ. Thời gian chỉ tính sau khi bạn bấm “Cho phép”.',
      en: 'Use co-ta-65320.web.app (not the preview link), allow microphone access when asked, and shout loudly close to the mic. Orange tiles when a Troop is selected need a HURRAH. Without a microphone, or if access is refused, the shout counts as −99 dBFS (it fails and the charge is spent); the app warns you before you start so you can cancel. The time only starts after you press “Allow”.',
    },
  },
  {
    id: 'record',
    keys: ['bien ban', 'ghi lai', 'luu', 'luu van', 'in', 'in bien ban', 'nuoc di', 'van da choi', 'xem lai', 'record', 'score sheet', 'notation', 'print', 'save', 'saved games', 'replay', 'moves'],
    q: { vi: 'App có ghi lại các nước đi không? Xem và in biên bản ở đâu?', en: 'Does the app record the moves? Where can I see and print the score sheet?' },
    a: {
      vi: 'Có. Trong lúc chơi, bảng “Biên bản” (dưới phần chú giải) ghi mọi nước theo ký hiệu của sách luật; bên dưới có nút Sao chép, Tải về (.txt) và In biên bản. Ván chơi với máy và hai người cùng máy được tự lưu trên thiết bị: vào menu → “📜 Ván đã chơi” để xem lại từng nước và in. Ván online xem ở Hồ sơ → Lịch sử → Xem lại.',
      en: 'Yes. While playing, the “Moves” list (under the legend) records every ply in the rule-book notation, with Copy, Download (.txt) and Print buttons below it. Games against the computer and two-player games are saved on this device: menu → “📜 Played games” to replay and print them. Online games are under Profile → History → Replay.',
    },
  },
  {
    id: 'install',
    keys: ['cai', 'cai dat', 'tai', 'tai app', 'ung dung', 'app', 'man hinh chinh', 'offline', 'ngoai tuyen', 'khong co mang', 'install', 'home screen', 'download', 'iphone', 'android'],
    q: { vi: 'Cài Cờ Ta lên điện thoại / chơi không cần mạng?', en: 'Install Cờ Ta on my phone / play offline?' },
    a: {
      vi: 'Mở co-ta-65320.web.app. Trên Android hoặc máy tính (Chrome, Edge), bấm nút “📲 Cài ứng dụng” ở menu. Trên iPhone/iPad, mở bằng Safari, bấm nút Chia sẻ rồi chọn “Thêm vào MH chính”. Sau khi cài, app mở như ứng dụng thường và chơi được cả khi không có mạng (với máy, 2 người, đố hôm nay, hướng dẫn); chơi online thì cần mạng. Khi có bản mới, app sẽ hỏi bạn có muốn cập nhật không.',
      en: 'Open co-ta-65320.web.app. On Android or a computer (Chrome, Edge), press “📲 Install the app” in the menu. On iPhone/iPad, open it in Safari, tap Share, then “Add to Home Screen”. Once installed it opens like a normal app and works offline (computer, pass-and-play, daily puzzle, tutorial); online play needs a connection. When a new version is out, the app asks whether to update.',
    },
  },
  {
    id: 'ranger',
    keys: ['biet kich', 'ranger', 'phu hieu', 'insignia'],
    q: { vi: 'Biệt kích là gì?', en: 'What is a Ranger?' },
    a: {
      vi: 'Đầu ván, Đỏ bí mật chọn 2 Lính, Xanh chọn 3 Lính làm Biệt kích (chấm vàng chỉ bạn thấy). Khi lộ diện, Biệt kích đi được cả chéo và không theo Luật Sông. Ô màu vàng là ô cần lộ diện mới đi được.',
      en: 'At the start Red secretly picks 2 Troops and Green 3 as Rangers (a yellow dot only you can see). Once revealed, a Ranger may move diagonally and ignores the River Law. Yellow tiles need a reveal.',
    },
  },
  {
    id: 'sacrifice',
    keys: ['hien te', 'sacrifice', 'hoi sinh', 'resurrect', 'mang'],
    q: { vi: 'Hiến tế dùng thế nào?', en: 'How does Sacrifice work?' },
    a: {
      vi: 'Khi còn Diều hoặc Bồ câu và tổng số quân còn sống dưới 10, nút Hiến tế sáng lên. Chọn quân để hiến (phải có Diều hoặc Bồ câu). Số mạng hồi sinh bằng số mạng hiến trừ 1. Đối phương chọn trước: quân nào được về, hoặc đặt ở ô nào.',
      en: 'With a Kite or Pigeon alive and fewer than 10 living pieces in all, the Sacrifice button lights up. Pick the pieces to offer (a Kite or Pigeon is required). Lives back = lives offered − 1. The opponent chooses first: which pieces return, or where.',
    },
  },
  {
    id: 'surround',
    keys: ['vay', 'surround', 'bat song', 'capture'],
    q: { vi: 'Vây quân thế nào?', en: 'How does surrounding work?' },
    a: {
      vi: '4 quân địch đứng đối xứng quanh một quân, cùng khoảng cách, đường giữa trống (trên–dưới–trái–phải hoặc 4 góc chéo). Cách 1 ô: bắt sống; cách 2 ô: tiêu diệt; cách 3 ô: choáng. Ở biên cần 3 quân, ở góc cần 2.',
      en: 'Four enemies symmetric around a piece at the same distance with clear lines (up/down/left/right or diagonal corners). 1 tile: captured; 2: destroyed; 3: stunned. 3 pieces on an edge, 2 in a corner.',
    },
  },
  {
    id: 'online',
    keys: ['online', 'choi online', 'ban be', 'friend', 'moi', 'invite', 'phong', 'room', 'link'],
    q: { vi: 'Chơi online với bạn bè thế nào?', en: 'How do I play a friend online?' },
    a: {
      vi: 'Vào Chơi online → Chơi ngay (không cần tài khoản) hoặc đăng nhập → Tạo phòng mời bạn → Chép link và gửi cho bạn. Bạn bè mở link rồi bấm Chơi ngay là vào ván, không cần đăng ký. Ván có người chơi bằng tên khách thì không tính xếp hạng.',
      en: 'Play online → Play now (no account needed) or sign in → Invite a friend → Copy link and send it. Your friend opens the link and taps Play now to join, without signing up. Games with a guest are unrated.',
    },
  },
  {
    id: 'rating',
    keys: ['diem', 'rating', 'xep hang', 'rank', 'glicko', 'elo'],
    q: { vi: 'Điểm xếp hạng tính thế nào?', en: 'How is the rating calculated?' },
    a: {
      vi: 'Điểm dùng công thức Glicko-2, bắt đầu từ 1500. Người mới lên xuống nhiều, càng chơi nhiều càng ổn định. Chỉ ván có xếp hạng (tìm trận, hoặc phòng có tick Tính điểm) mới đổi điểm. Ván thách đấu được nhân đôi điểm.',
      en: 'Ratings use Glicko-2, starting at 1500. New players move a lot, then settle. Only rated games (automatch, or rooms marked Rated) change it. Challenges count double.',
    },
  },
  {
    id: 'time',
    keys: ['thoi gian', 'dong ho', 'clock', 'time', 'het gio', 'timeout'],
    q: { vi: 'Thời gian và hết giờ?', en: 'Time controls and timeouts?' },
    a: {
      vi: 'Có kiểu cả ván (5, 10, 15 phút) và kiểu mỗi nước (15 hoặc 30 giây). Hết giờ cả ván là thua. Hết giờ một nước thì nước đó bị tính là bỏ lượt.',
      en: 'Whole-game clocks (5, 10, 15 min) or per-move clocks (15 or 30 s). Running out of game time loses; running out of move time skips that move.',
    },
  },
  {
    id: 'draw',
    keys: ['hoa', 'draw', 'bo luot', 'skip'],
    q: { vi: 'Khi nào thì hoà?', en: 'When is it a draw?' },
    a: {
      vi: 'Được phép bỏ lượt, nhưng không quá 2 lần liên tiếp. Nếu cả hai bên cùng bỏ lượt hai lần liên tiếp, ván hoà. Khi chơi online, bạn cũng có thể bấm “Xin hoà”; đối thủ đồng ý thì ván hoà.',
      en: 'Skipping a ply is allowed, but not three times in a row. If both sides skip twice in a row, the game is drawn. Online you can also press “Offer draw”; the game is drawn if your opponent accepts.',
    },
  },
  {
    id: 'password',
    keys: ['mat khau', 'password', 'quen', 'forgot', 'dang nhap', 'login', 'sign in'],
    q: { vi: 'Quên mật khẩu?', en: 'Forgot your password?' },
    a: {
      vi: 'Ở màn hình đăng nhập, nhập email rồi bấm Quên mật khẩu. Email đặt lại có thể nằm trong mục Spam.',
      en: 'On the sign-in screen, type your email and tap Forgot password. The reset email may land in Spam.',
    },
  },
  {
    id: 'profile',
    keys: ['ho so', 'profile', 'anh dai dien', 'avatar', 'quoc gia', 'country', 'gioi thieu', 'bio', 'ten', 'username'],
    q: { vi: 'Đổi ảnh đại diện, quốc gia, giới thiệu?', en: 'Change avatar, country, bio?' },
    a: {
      vi: 'Vào Chơi online → Hồ sơ → Sửa hồ sơ. Tài khoản Thường chọn ảnh có sẵn, giới thiệu tối đa 20 từ. Quốc gia chỉ chọn được một lần.',
      en: 'Play online → Profile → Edit profile. Regular accounts pick a default avatar and a bio of up to 20 words. The country can be set only once.',
    },
  },
  {
    id: 'report',
    keys: ['bao cao', 'report', 'gian lan', 'cheat', 'chui', 'quay roi', 'harass', 'chan', 'block'],
    q: { vi: 'Báo cáo người chơi xấu?', en: 'Report a player?' },
    a: {
      vi: 'Mở hồ sơ người đó → Báo cáo → chọn lý do, ngày giờ xảy ra, rồi xác nhận hai lần. Đội ngũ quản trị sẽ xem xét. Bạn cũng có thể bấm Chặn để người đó không nhắn tin, kết bạn hay thách đấu bạn được nữa.',
      en: 'Open their profile → Report → choose the reason and when it happened, then confirm twice. Moderators will review it. You can also Block them so they can no longer message, befriend or challenge you.',
    },
  },
  {
    id: 'premium',
    keys: ['tra phi', 'premium', 'silver', 'pearl', 'gold', 'nang cap', 'upgrade', 'mua', 'buy'],
    q: { vi: 'Gói Silver / Pearl / Gold?', en: 'Silver / Pearl / Gold tiers?' },
    a: {
      vi: 'Các gói trả phí đang được chuẩn bị và sẽ có trong bản cập nhật tới.',
      en: 'Paid tiers are being prepared and will arrive in a coming update.',
    },
  },
];

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Best FAQ for a question, or null when nothing matches well enough. */
export function answer(question: string): Faq | null {
  const q = ` ${normalize(question)} `;
  let best: Faq | null = null;
  let score = 0;
  for (const f of FAQ) {
    let sc = 0;
    for (const k of f.keys) if (q.includes(` ${k} `)) sc += k.includes(' ') ? 2 : 1;
    if (sc > score) {
      score = sc;
      best = f;
    }
  }
  return score > 0 ? best : null;
}
