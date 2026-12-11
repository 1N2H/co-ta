import { describe, expect, it } from 'vitest';
import { AVATARS, checkBio, flagOf, parseAvatar, presenceOf } from './profile';

describe('profile rules', () => {
  it('limits the bio to 20 words / 200 characters', () => {
    expect(checkBio('Thích chơi cờ Ta vào buổi tối.')).toBeNull();
    expect(checkBio('a '.repeat(21))).toBe('bio-too-many-words');
    expect(checkBio('x'.repeat(201))).toBe('bio-too-long');
  });

  it('blocks profanity but not ordinary Vietnamese words', () => {
    expect(checkBio('các bạn lớn tuổi chơi rất hay')).toBeNull();
    expect(checkBio('đồ vcl')).toBe('bio-inappropriate');
    expect(checkBio('what the FUCK')).toBe('bio-inappropriate');
  });

  it('parses avatars and flags', () => {
    expect(AVATARS).toContain('K-blue');
    expect(parseAvatar('nonsense').piece).toBe('L');
    expect(flagOf('VN')).toBe('🇻🇳');
  });

  it('derives presence from the last heartbeat', () => {
    expect(presenceOf(1000, 1000 + 60_000)).toBe('online');
    expect(presenceOf(1000, 1000 + 5 * 60_000)).toBe('idle');
    expect(presenceOf(1000, 1000 + 60 * 60_000)).toBe('offline');
    expect(presenceOf(undefined, 0)).toBe('offline');
  });
});
