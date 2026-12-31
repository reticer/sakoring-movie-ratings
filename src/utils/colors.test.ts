import { describe, it, expect } from 'vitest';
import { MEMBER_COLOR_PALETTE, getNextMemberColor, getPersonColor } from './colors';

describe('colors utils', () => {
  it('assigns distinct colors for the first 5+ family members', () => {
    const used: string[] = [];
    for (let i = 0; i < 6; i++) {
      const next = getNextMemberColor(used);
      expect(used).not.toContain(next);
      used.push(next);
    }
    expect(new Set(used).size).toBe(6);
  });

  it('skips colors already assigned regardless of case', () => {
    const first = MEMBER_COLOR_PALETTE[0].hex.toUpperCase();
    const second = MEMBER_COLOR_PALETTE[1].hex;
    expect(getNextMemberColor([first, second])).toBe(MEMBER_COLOR_PALETTE[2].hex);
  });

  it('cycles deterministically when all palette colors are taken', () => {
    const allUsed = MEMBER_COLOR_PALETTE.map((c) => c.hex);
    expect(getNextMemberColor(allUsed)).toBe(MEMBER_COLOR_PALETTE[0].hex);
  });

  it('returns explicit person color or deterministic fallback', () => {
    expect(getPersonColor({ id: 1, color: '#123456' })).toBe('#123456');
    expect(getPersonColor({ id: 2, color: null })).toBe(MEMBER_COLOR_PALETTE[2].hex);
  });
});
