import { FOODS } from '@/data/foods';

import { portionNutrients } from '../food';
import {
  bloodSugarG,
  canAsk,
  findPattern,
  fisher,
  groupMeals,
  lunchAskAt,
  mealNow,
  mealsLike,
  oftenSleepy,
  peakWindow,
  sugarFrom,
  sugarWith,
  usualSugar,
  type Feeling,
  type Meal,
  type MealEntry,
} from '../meal';

const at = (hour: number, minute = 0) => new Date(2027, 0, 1, hour, minute).getTime();
const entry = (id: number, loggedAt: number, carbs = 50, kcal = 300, fibre: number | null = 2): MealEntry => ({
  id, name: `Food ${id}`, day: '2027-01-01', loggedAt, nutrients: { kcal, carbs, fibre },
});
const meal = (sugarG: number, feeling: Feeling | null = null, eatenAt = at(13)): Meal => ({
  ids: [1], names: ['Rice'], day: '2027-01-01', loggedAt: eatenAt, lastLoggedAt: eatenAt, eatenAt, sugarG, feeling,
});
const many = (n: number, sugarG: number, feeling: Feeling) => Array.from({ length: n }, () => meal(sugarG, feeling));

describe('sugar', () => {
  it('is the carbs without the fibre, and never less than none', () => {
    expect(sugarFrom({ carbs: 56, fibre: 4 })).toBe(52);
    expect(sugarFrom({ carbs: 56, fibre: null })).toBe(56);
    expect(sugarFrom({ carbs: 1, fibre: 3 })).toBe(0);
  });

  it('comes to about 56 g for a bowl of pakhala', () => {
    const pakhala = FOODS.find(({ key }) => key === 'pakhala')!;
    const bowl = portionNutrients(pakhala.per100, { serving: pakhala.servings[0]!, quantity: 1 });
    expect(sugarFrom(bowl)).toBeGreaterThan(53);
    expect(sugarFrom(bowl)).toBeLessThan(57);
  });

  it('in the blood follows body weight', () => {
    expect([50, 70, 90].map(bloodSugarG)).toEqual([3, 4, 5]);
  });
});

describe('meals', () => {
  it('are foods logged within an hour of each other', () => {
    const meals = groupMeals([entry(1, at(8)), entry(2, at(13)), entry(3, at(13, 50)), entry(4, at(14, 51))], []);
    expect(meals.map(({ ids }) => ids)).toEqual([[1], [2, 3], [4]]);
    expect(meals[1]).toMatchObject({ sugarG: 96, loggedAt: at(13), lastLoggedAt: at(13, 50), eatenAt: at(13), feeling: null });
  });

  it('end at midnight, and a cup of tea is not one', () => {
    const late = { ...entry(2, at(24, 10)), day: '2027-01-02' };
    expect(groupMeals([entry(1, at(23, 50)), late], [])).toHaveLength(2);
    expect(groupMeals([entry(1, at(16), 8, 60)], [])).toEqual([]);
  });

  it('keep what was said about any of their foods', () => {
    const [found] = groupMeals([entry(1, at(13)), entry(2, at(13, 5))], [{ foodId: 2, eatenAt: at(12, 15), feeling: 'sleepy' }]);
    expect(found).toMatchObject({ eatenAt: at(12, 15), feeling: 'sleepy' });
  });

  it('stay for four hours, also when the clock on screen is a little behind', () => {
    const meals = [meal(50)];
    expect(mealNow(meals, at(13) - 20_000)).toBe(meals[0]);
    expect(mealNow(meals, at(16, 59))).toBe(meals[0]);
    expect(mealNow(meals, at(17))).toBeNull();
    expect(mealNow(meals, at(11))).toBeNull();
    expect(mealNow([], at(13))).toBeNull();
  });

  it('peak between about 30 and 80 minutes, in round times', () => {
    expect(peakWindow(at(13))).toEqual({ from: at(13, 30), to: at(14, 20) });
    expect(canAsk(meal(50), at(13, 29))).toBe(false);
    expect(canAsk(meal(50), at(13, 30))).toBe(true);
  });

  it('have a usual size once there are five others', () => {
    const now = meal(90);
    const before = [20, 40, 50, 60, 300].map((g) => meal(g));
    expect(usualSugar([...before, now], now)).toBe(50);
    expect(usualSugar([...before.slice(1), now], now)).toBeNull();
  });

  it('count what is on the plate already', () => {
    const entries = [entry(1, at(8), 40), entry(2, at(12, 55), 30), entry(3, at(13, 10), 20)];
    expect(sugarWith({ carbs: 60, fibre: 0 }, entries, '2027-01-01', at(13, 15))).toBe(60 + 18 + 28);
    expect(sugarWith({ carbs: 60, fibre: 0 }, entries, '2027-01-01', at(19))).toBe(60);
    expect(sugarWith({ carbs: 60, fibre: 0 }, entries, '2027-01-02', at(13, 15))).toBe(60);
  });
});

describe('the pattern', () => {
  it('compares with meals of about the same size only', () => {
    const meals = [...many(3, 60, 'sleepy'), meal(70, 'awake'), meal(150, 'awake'), meal(62)];
    expect(mealsLike(62, meals)).toEqual({ sleepy: 3, total: 4 });
    expect(mealsLike(150, meals)).toBeNull();
    const now = meals[0]!;
    expect(mealsLike(60, meals, now)).toBeNull(); // itself doesn't count
  });

  it('needs ten answers', () => {
    expect(findPattern([])).toEqual({ kind: 'learning', left: 10 });
    expect(findPattern([...many(9, 60, 'sleepy'), meal(20)])).toEqual({ kind: 'learning', left: 1 });
  });

  it('finds a real difference, in either direction', () => {
    const big = [...many(7, 90, 'sleepy'), ...many(1, 95, 'normal')];
    const small = [...many(1, 30, 'sleepy'), ...many(7, 35, 'awake')];
    expect(findPattern([...big, ...small])).toEqual({
      kind: 'bigger', bigger: { sleepy: 7, total: 8 }, smaller: { sleepy: 1, total: 8 },
    });
    expect(findPattern([...many(6, 90, 'awake'), ...many(6, 30, 'sleepy')]).kind).toBe('smaller');
  });

  it('does not call chance a pattern', () => {
    const meals = [...many(3, 90, 'sleepy'), ...many(2, 90, 'awake'), ...many(2, 30, 'sleepy'), ...many(3, 30, 'awake')];
    expect(findPattern(meals).kind).toBe('none');
    expect(findPattern(many(12, 60, 'sleepy'))).toEqual({ kind: 'same' });
  });

  it('rarely cries wolf when size has nothing to do with it', () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let wrong = 0;
    for (let person = 0; person < 1000; person++) {
      const meals = Array.from({ length: 20 }, () => meal(20 + random() * 80, random() < 0.4 ? 'sleepy' : 'awake'));
      if (!['none', 'same'].includes(findPattern(meals).kind)) wrong++;
    }
    expect(wrong).toBeLessThan(50);
  });

  it('matches known values of the exact test', () => {
    expect(fisher({ sleepy: 3, total: 4 }, { sleepy: 1, total: 4 })).toBeCloseTo(0.4857, 4); // the tea test
    expect(fisher({ sleepy: 5, total: 5 }, { sleepy: 0, total: 5 })).toBeCloseTo(0.00794, 5);
    expect(fisher({ sleepy: 0, total: 6 }, { sleepy: 0, total: 6 })).toBe(1);
  });

  it('notices sleepiness after most meals', () => {
    expect(oftenSleepy([...many(6, 60, 'sleepy'), ...many(2, 60, 'awake')])).toBe(true);
    expect(oftenSleepy([...many(5, 60, 'sleepy'), ...many(3, 60, 'awake')])).toBe(false);
    expect(oftenSleepy(many(7, 60, 'sleepy'))).toBe(false);
  });
});

it('asks an hour after lunch, until there is an answer', () => {
  const day = '2027-01-01';
  const [breakfast, lunch, dinner] = [meal(40, null, at(8)), meal(60, null, at(13)), meal(60, null, at(20))];
  expect(lunchAskAt([breakfast, lunch, dinner], day)).toBe(at(14));
  expect(lunchAskAt([breakfast, dinner], day)).toBeNull();
  expect(lunchAskAt([{ ...lunch, feeling: 'awake' }], day)).toBeNull();
  expect(lunchAskAt([lunch], '2027-01-02')).toBeNull();
});
