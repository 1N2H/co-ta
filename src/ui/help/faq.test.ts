import { describe, expect, it } from 'vitest';
import { LESSONS } from '../tutorial/lessons';
import { FAQ, MAX_ANSWER, SUGGESTED, answer, faqById } from './faq';

describe('help assistant', () => {
  it.each([
    // Vietnamese
    ['Làm sao để thắng ván cờ?', 'win'],
    ['chiếu hết có thắng không', 'win'],
    ['Ngựa đi thế nào?', 'piece-H'],
    ['ngua di the nao', 'piece-H'],
    ['con pháo bắn sao', 'piece-G'],
    ['Diều ăn quân kiểu gì', 'piece-K'],
    ['quân sư ra khỏi thành khi nào', 'piece-A'],
    ['chúa có được ra khỏi thành không', 'piece-L'],
    ['Biệt kích đi thế nào', 'ranger'],
    ['bồ câu chuyển phát nhanh là gì', 'piece-P'],
    ['gián điệp tàng hình khi nào', 'piece-S'],
    ['luật sông là gì', 'river'],
    ['luat song', 'river'],
    ['sao quân của tôi bị choáng', 'stun'],
    ['cái còng tay nghĩa là gì', 'tied'],
    ['mảnh đạn trúng ô nào', 'collateral'],
    ['vây quân ở góc cần mấy quân', 'surround'],
    ['lính có đi lùi được không', 'veteran'],
    ['xung phong dùng sao', 'charge'],
    ['micro chưa chạy, hô HURRAH không được', 'hurrah'],
    ['hiến tế thế nào', 'sacrifice'],
    ['khi nào hoà', 'draw'],
    ['khi nào hòa', 'draw'],
    ['chấm cam là gì', 'colors'],
    ['thì thầm hurrah có được không', 'hurrah'],
    ['mới chơi nên bắt đầu từ đâu', 'beginner'],
    ['quên mật khẩu rồi', 'password'],
    ['muốn đổi ảnh đại diện trong hồ sơ', 'profile'],
    ['điểm xếp hạng tính sao', 'rating'],
    ['làm sao cài app lên điện thoại', 'install'],
    ['app có lưu biên bản nước đi không, in ở đâu', 'record'],
    ['hết ván làm sao biết mình đánh sai chỗ nào, có phân tích không', 'review'],
    ['app có gửi thông báo khi tới lượt tôi không', 'notify'],
    ['how can I see my mistakes after a game', 'review'],
    ['chơi online có cần tài khoản không', 'guest'],
    ['làm sao mời bạn bè vào phòng', 'online'],
    ['đổi sang tiếng việt', 'language'],
    ['các quân đi thế nào', 'moves'],
    ['ai đi trước', 'first'],
    ['chơi với bạn thế nào', 'online'],
    ['game này có mất tiền không', 'premium'],
    ['rớt mạng giữa ván thì sao', 'disconnect'],
    ['không nghe thấy tiếng', 'sound'],
    // English
    ['who moves first', 'first'],
    ['can I jump over pieces', 'jump'],
    ['no sound', 'sound'],
    ['How do I win?', 'win'],
    ['how does the horse move', 'piece-H'],
    ['How does the Elephnt move?', 'piece-E'],
    ['what does the chariott do', 'piece-C'],
    ['Can the troop go back?', 'veteran'],
    ['How does the river work?', 'river'],
    ['what are the orange dots', 'colors'],
    ['why is my piece grey', 'stun'],
    ['what does tied mean', 'tied'],
    ['when can the advisor leave the castle', 'piece-A'],
    ['How do I surround a piece?', 'surround'],
    ['what is HURRAH', 'charge'],
    ['how loud do I have to shout', 'hurrah'],
    ['my microphone is not working', 'hurrah'],
    ['how do I invite a friend', 'online'],
    ['can I play offline without internet', 'install'],
    ['do I need an account', 'guest'],
    ['is it free', 'premium'],
    ['how to block a player', 'report'],
    ['can a horse be blocked', 'piece-H'],
    ['how do I place the pigeon', 'deploy'],
    ['change language to English', 'language'],
    ['how long is a game', 'time'],
  ])('%s → %s', (q, id) => {
    expect(answer(q).faq?.id).toBe(id);
  });

  it('finds every question it offers itself', () => {
    for (const f of FAQ) for (const l of ['vi', 'en'] as const) expect(answer(f.q[l]).faq?.id, f.q[l]).toBe(f.id);
  });

  it('offers other questions, never the one just answered', () => {
    const { faq, next } = answer('Does the Band affect the Kite?');
    expect([faq, ...next].map((f) => f?.id)).toEqual(expect.arrayContaining(['piece-B', 'piece-K']));
    expect(next).not.toContain(faq);
  });

  it.each(['thời tiết hôm nay thế nào', 'what is the weather today', 'xin chào', '???', ''])('has no answer to "%s"', (q) => {
    expect(answer(q).faq).toBeNull();
  });

  it('is short, and its links lead somewhere', () => {
    expect(new Set(FAQ.map((f) => f.id)).size).toBe(FAQ.length);
    const lessons = new Set(LESSONS.map((l) => l.id));
    for (const f of FAQ) {
      for (const l of ['vi', 'en'] as const) expect(f.a[l].length, `${f.id} ${l}`).toBeLessThanOrEqual(MAX_ANSWER);
      if (f.lesson) expect(lessons, f.id).toContain(f.lesson);
      for (const r of f.related ?? []) expect(faqById(r), `${f.id} → ${r}`).toBeDefined();
    }
    for (const id of SUGGESTED.flatMap((s) => s.ids)) expect(faqById(id), id).toBeDefined();
  });
});
