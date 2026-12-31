import { EMPTY_DRAFT, isAnswered, toNewProfile, type Draft } from '../draft';
import { HEIGHT_SCALES, WEIGHT_SCALES } from '../scales';

const full: Draft = {
  ...EMPTY_DRAFT,
  name: '  Test  ',
  sex: 'female',
  activity: 'light',
  goal: 'lose',
  diet: 'veg',
};

describe('onboarding answers', () => {
  it('needs every choice before it makes a profile', () => {
    expect(toNewProfile(EMPTY_DRAFT)).toBeNull();
    expect(toNewProfile({ ...full, diet: null })).toBeNull();
    expect(toNewProfile({ ...full, name: '   ' })).toBeNull();
    expect(toNewProfile(full)?.name).toBe('Test');
  });

  it('drops a loss goal that became unsafe after going back', () => {
    expect(isAnswered('goal', full)).toBe(true);
    expect(isAnswered('goal', { ...full, age: 16 })).toBe(false);
    expect(toNewProfile({ ...full, kg: 45 })).toBeNull();
  });
});

describe('unit scales', () => {
  it('keeps every position inside what the database accepts', () => {
    for (const { scale, toMetric } of Object.values(HEIGHT_SCALES)) {
      expect(toMetric(scale.min)).toBeGreaterThanOrEqual(90);
      expect(toMetric(scale.max)).toBeLessThanOrEqual(260);
    }
    for (const { scale, toMetric } of Object.values(WEIGHT_SCALES)) {
      expect(toMetric(scale.min)).toBeGreaterThanOrEqual(20);
      expect(toMetric(scale.max)).toBeLessThanOrEqual(400);
    }
  });

  it('does not change a saved value just by looking at it in another unit', () => {
    expect(HEIGHT_SCALES.ft.fromMetric(183)).toBe(72);
    expect(WEIGHT_SCALES.lb.fromMetric(70)).toBe(154);
  });
});
