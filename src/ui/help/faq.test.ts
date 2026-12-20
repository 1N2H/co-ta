import { describe, expect, it } from 'vitest';
import { answer } from './faq';

describe('FAQ assistant', () => {
  it.each([
    ['Làm sao để thắng ván cờ?', 'win'],
    ['micro chưa chạy, hô HURRAH không được', 'hurrah'],
    ['Biệt kích đi thế nào', 'ranger'],
    ['quên mật khẩu rồi', 'password'],
    ['muốn đổi ảnh đại diện trong hồ sơ', 'profile'],
    ['How does the river work?', 'river'],
    ['how do I invite a friend', 'online'],
    ['điểm xếp hạng tính sao', 'rating'],
    ['khi nào hoà', 'draw'],
    ['làm sao cài app lên điện thoại', 'install'],
    ['app có lưu biên bản nước đi không, in ở đâu', 'record'],
    ['can I play offline without internet', 'install'],
  ])('%s → %s', (q, id) => {
    expect(answer(q)?.id).toBe(id);
  });

  it('returns nothing for unrelated questions', () => {
    expect(answer('thời tiết hôm nay thế nào')).toBeNull();
  });
});
