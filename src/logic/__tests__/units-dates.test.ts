import { currentAge, dayPart, formatDay, localDay } from '../dates';
import { formatHeight, formatWeight, formatWhole, inchesToCm, kgToLb, lbToKg } from '../units';

describe('units', () => {
  it('formats height both ways', () => {
    expect(formatHeight(182.88, 'ft')).toBe('6\'0"');
    expect(formatHeight(182.88, 'cm')).toBe('183 cm');
    expect(formatHeight(inchesToCm(71.6), 'ft')).toBe('6\'0"');
  });

  it('formats weight and survives a round trip', () => {
    expect(formatWeight(70, 'kg')).toBe('70.0 kg');
    expect(formatWeight(70, 'lb')).toBe('154 lb');
    expect(lbToKg(kgToLb(82.5))).toBeCloseTo(82.5, 10);
  });

  it('groups thousands', () => {
    expect(formatWhole(2098.5)).toBe('2,099');
    expect(formatWhole(950)).toBe('950');
  });
});

describe('dates', () => {
  it('counts age up on the anniversary of the day it was entered', () => {
    expect(currentAge(17, '2026-12-31', new Date(2027, 11, 30))).toBe(17);
    expect(currentAge(17, '2026-12-31', new Date(2027, 11, 31))).toBe(18);
    expect(currentAge(24, '2026-12-31', new Date(2026, 11, 1))).toBe(24);
  });

  it('uses the local calendar day', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('labels days', () => {
    expect(formatDay('2026-12-31', '2026-12-31')).toBe('Today');
    expect(formatDay('2026-12-30', '2026-12-31')).toBe('30 Dec');
    expect(formatDay('2025-12-30', '2026-12-31')).toBe('30 Dec 2025');
  });

  it('knows the part of the day', () => {
    expect(dayPart(new Date(2026, 0, 1, 11, 59))).toBe('Morning');
    expect(dayPart(new Date(2026, 0, 1, 12))).toBe('Afternoon');
    expect(dayPart(new Date(2026, 0, 1, 17))).toBe('Evening');
  });
});
