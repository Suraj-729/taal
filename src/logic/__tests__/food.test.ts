import { FOODS } from '@/data/foods';

import {
  addUp,
  browseOrder,
  defaultPortion,
  formFrom,
  GRAMS,
  nudge,
  plural,
  portionNutrients,
  portionText,
  readFoodForm,
  readNumber,
  refit,
  searchFoods,
  switchServing,
  type Food,
  type FoodForm,
  type Portion,
} from '../food';

const food = (key: string): Food => {
  const found = FOODS.find((f) => f.key === key);
  if (!found) throw new Error(`No food called ${key}`);
  return found;
};
const names = (foods: readonly Food[]) => foods.map((f) => f.name);

describe('the food list', () => {
  it('has every food the spec asks for', () => {
    for (const word of [
      'roti', 'rice', 'dal', 'paneer', 'egg', 'chicken', 'curd', 'poha', 'idli', 'dosa', 'chana',
      'soya', 'whey',
    ]) {
      expect(searchFoods(FOODS, word, 'nonveg').length).toBeGreaterThan(0);
    }
  });

  it('gives every food its own key, a source and a serving', () => {
    expect(new Set(FOODS.map((f) => f.key)).size).toBe(FOODS.length);
    expect(new Set(FOODS.map((f) => f.name)).size).toBe(FOODS.length);
    for (const { key, source, servings } of FOODS) {
      expect(key).toMatch(/^[a-z-]+$/); // never clashes with "my:1"
      expect(source.from).not.toBe('you');
      if (source.from === 'usda') expect(source.id).toBeGreaterThan(100_000);
      expect(servings.length).toBeGreaterThan(0);
      expect(servings.every((s) => s.g > 0)).toBe(true);
    }
  });

  it('has calories that agree with the protein, carbs and fat', () => {
    for (const { name, per100: n } of FOODS) {
      expect(n.protein + n.carbs + n.fat).toBeLessThanOrEqual(100.5);
      // Fibre gives between 0 and 4 kcal a gram, depending on the table.
      const most = 4 * n.protein + 4 * n.carbs + 9 * n.fat;
      const least = most - 4 * (n.fibre ?? 0);
      expect({ name, ok: n.kcal >= least * 0.9 - 6 && n.kcal <= most * 1.1 + 6 }).toEqual({ name, ok: true });
    }
  });

  it('works out dishes from everything in them, water included', () => {
    for (const { source } of FOODS) {
      if (source.from !== 'recipe') continue;
      expect(source.parts.reduce((sum, part) => sum + part.g, 0)).toBeCloseTo(100, 6);
    }
    // 100 g of roti is 70 g of flour: 340 × 0.7 and 13.2 × 0.7.
    expect(food('roti').per100).toMatchObject({ kcal: 238, protein: expect.closeTo(9.24, 6) });
  });
});

describe('portions', () => {
  it('scales every number by weight', () => {
    // 3 eggs of 50 g, at 155 kcal and 12.6 g protein per 100 g.
    const eggs = portionNutrients(food('egg').per100, { serving: { name: 'egg', g: 50 }, quantity: 3 });
    expect(eggs.kcal).toBeCloseTo(232.5, 6);
    expect(eggs.protein).toBeCloseTo(18.9, 6);
  });

  it('adds up a day, and leaves out fibre a packet never listed', () => {
    const known = { kcal: 100, protein: 5, carbs: 10, fat: 2, fibre: 3 };
    expect(addUp([known, { ...known, fibre: null }])).toEqual({
      kcal: 200, protein: 10, carbs: 20, fat: 4, fibre: 3,
    });
    expect(addUp([])).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });
  });

  it('steps by halves, whole almonds and tens of grams', () => {
    const at = (serving: Portion['serving'], quantity: number) => ({ serving, quantity });
    const roti = { name: 'roti', g: 40, start: 2 };
    expect(nudge(at(roti, 2), 1).quantity).toBe(2.5);
    expect(nudge(at(roti, 0.5), -1).quantity).toBe(0.5);
    expect(nudge(at(roti, 50), 1).quantity).toBe(50);
    expect(nudge(at({ name: 'almond', g: 1.2, start: 10 }, 10), 1).quantity).toBe(11);
    expect(nudge(at(GRAMS, 114), 1).quantity).toBe(120);
    expect(nudge(at(GRAMS, 114), -1).quantity).toBe(110);
    expect(nudge(at(GRAMS, 10), -1).quantity).toBe(10);
    expect(nudge(at(GRAMS, 2000), 1).quantity).toBe(2000);
  });

  it('keeps the weight when the unit changes', () => {
    const [medium, small] = food('dosa').servings;
    if (!medium || !small) throw new Error('Dosa needs two sizes');
    const grams = switchServing({ serving: medium, quantity: 1.5 }, GRAMS);
    expect(grams.quantity).toBe(120);
    expect(switchServing(grams, small).quantity).toBe(3.5); // 122.5 g is the nearest half
    expect(switchServing({ serving: GRAMS, quantity: 1 }, medium).quantity).toBe(0.5);
  });

  it('uses the new weight of a serving that was changed later', () => {
    const now: Food = { ...food('egg'), servings: [{ name: 'egg', g: 60 }] };
    expect(refit(now, { serving: { name: 'egg', g: 50 }, quantity: 2 })).toEqual({
      serving: { name: 'egg', g: 60 },
      quantity: 2,
    });
  });

  it('says amounts the way people do', () => {
    expect(portionText(defaultPortion(food('roti')))).toBe('2 roti, 80 g');
    expect(portionText({ serving: { name: 'katori', g: 150 }, quantity: 1.5 })).toBe('1.5 katori, 225 g');
    expect(portionText({ serving: GRAMS, quantity: 90 })).toBe('90 g');
    expect(portionText({ serving: { name: 'almond', g: 1.2 }, quantity: 12 })).toBe('12 almonds, 14.4 g');
    expect(['slice', 'glass', 'medium mango', 'walnut half', 'medium dosa'].map((n) => plural(n, 2))).toEqual([
      'slices', 'glasses', 'medium mangoes', 'walnut halves', 'medium dosa',
    ]);
    expect(plural('slice', 1)).toBe('slice');
  });
});

describe('search', () => {
  it('finds foods by other names and spellings', () => {
    expect(names(searchFoods(FOODS, 'chapati', 'nonveg'))[0]).toBe('Roti');
    expect(names(searchFoods(FOODS, 'dahi', 'nonveg'))[0]).toBe('Curd');
    expect(names(searchFoods(FOODS, 'anda', 'nonveg'))[0]).toBe('Egg, boiled');
    expect(names(searchFoods(FOODS, 'CHOLE', 'nonveg'))[0]).toBe('Chana masala');
  });

  it('needs every word, in any order', () => {
    expect(names(searchFoods(FOODS, 'curry chicken', 'nonveg'))).toEqual([
      'Chicken curry, home style',
      'Chicken curry, mostly gravy',
    ]);
    expect(searchFoods(FOODS, 'chicken zzz', 'nonveg')).toEqual([]);
    expect(searchFoods(FOODS, '  ', 'nonveg')).toEqual([]);
    expect(searchFoods(FOODS, '???', 'nonveg')).toEqual([]);
  });

  it('puts names that start with the word first, then everyday foods', () => {
    expect(names(searchFoods(FOODS, 'rice', 'nonveg'))[0]).toBe('Rice, cooked');
    expect(names(searchFoods(FOODS, 'egg', 'nonveg'))[0]).toBe('Egg, boiled');
  });

  it('shows veg foods first to people who eat veg, and hides nothing', () => {
    const list = browseOrder(FOODS, 'veg');
    const firstNonVeg = list.findIndex((f) => !f.veg);
    expect(list.slice(firstNonVeg).every((f) => !f.veg)).toBe(true);
    expect(list).toHaveLength(FOODS.length);
    expect(searchFoods(FOODS, 'biryani', 'veg')[0]?.veg).toBe(true);
    expect(searchFoods(FOODS, 'biryani', 'veg')).toHaveLength(3);
  });
});

describe('adding your own food', () => {
  const bar: FoodForm = {
    name: ' Protein bar ', basis: 'serving', servingG: '60', kcal: '240', protein: '20', carbs: '24',
    fat: '7,5', fibre: '',
  };

  it('turns a serving into numbers per 100 g', () => {
    expect(readFoodForm(bar)).toEqual({
      ok: true,
      name: 'Protein bar',
      servingG: 60,
      per100: {
        kcal: expect.closeTo(400, 6), protein: expect.closeTo(33.333, 2), carbs: expect.closeTo(40, 6),
        fat: expect.closeTo(12.5, 6), fibre: null,
      },
    });
  });

  it('says what is missing or cannot be right', () => {
    const problem = (change: Partial<FoodForm>) => {
      const result = readFoodForm({ ...bar, ...change });
      return result.ok ? null : result.problem;
    };
    expect(problem({ name: '  ' })).toBe('name');
    expect(problem({ servingG: '0' })).toBe('serving');
    expect(problem({ servingG: '' })).toBe('serving');
    expect(problem({ kcal: '' })).toBe('numbers');
    expect(problem({ protein: '-4' })).toBe('numbers');
    expect(problem({ fibre: 'lots' })).toBe('numbers');
    expect(problem({ protein: '40' })).toBe('too-heavy'); // 71.5 g of nutrients in a 60 g bar
    expect(problem({ kcal: '900' })).toBe('too-much-energy');
    expect(problem({ basis: '100g', fibre: '0' })).toBeNull();
  });

  it('reads only plain numbers', () => {
    expect(['7,5', ' 12 ', '.5', '0'].map(readNumber)).toEqual([7.5, 12, 0.5, 0]);
    expect(['', '1.2.3', '1e5', 'abc', '-1'].map(readNumber)).toEqual([null, null, null, null, null]);
  });

  it('comes back unchanged when opened for editing', () => {
    const first = readFoodForm({ ...bar, basis: '100g', fibre: '4' });
    if (!first.ok) throw new Error(first.problem);
    const saved: Food = {
      key: 'my:1', name: first.name, also: '', veg: true, per100: first.per100,
      servings: [{ name: 'serving', g: first.servingG }], source: { from: 'you' },
    };
    expect(readFoodForm(formFrom(saved))).toEqual(first);
  });
});
