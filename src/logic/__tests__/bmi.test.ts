import { bmiBand, calculateBmi, formatBmi } from '../bmi';

describe('calculateBmi', () => {
  it('divides kg by metres squared', () => {
    expect(calculateBmi(70, 175)).toBeCloseTo(22.857, 3);
    expect(calculateBmi(100, 200)).toBe(25);
  });

  it('rejects impossible input', () => {
    expect(() => calculateBmi(0, 170)).toThrow(RangeError);
    expect(() => calculateBmi(70, 0)).toThrow(RangeError);
    expect(() => calculateBmi(NaN, 170)).toThrow(RangeError);
  });
});

describe('bmiBand', () => {
  it.each([
    [18.49, 'underweight'],
    [18.5, 'normal'],
    [22.99, 'normal'],
    [23, 'overweight'],
    [24.99, 'overweight'],
    [25, 'obese'],
    [45, 'obese'],
  ])('Indian bands: %p is %s', (bmi, id) => {
    expect(bmiBand(bmi, 'indian', 30)?.id).toBe(id);
  });

  it.each([
    [18.49, 'underweight'],
    [18.5, 'normal'],
    [24.99, 'normal'],
    [25, 'overweight'],
    [29.99, 'overweight'],
    [30, 'obese'],
  ])('WHO bands: %p is %s', (bmi, id) => {
    expect(bmiBand(bmi, 'who', 30)?.id).toBe(id);
  });

  it('gives no adult band under 18', () => {
    expect(bmiBand(26, 'indian', 17)).toBeNull();
    expect(bmiBand(26, 'indian', 18)?.id).toBe('obese');
  });
});

describe('formatBmi', () => {
  it('never rounds up into the next band', () => {
    expect(formatBmi(22.97)).toBe('22.9');
    expect(formatBmi(23)).toBe('23.0');
    expect(formatBmi(22.9999999999)).toBe('23.0');
  });
});
