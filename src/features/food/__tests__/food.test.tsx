import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { FOODS } from '@/data/foods';
import {
  defaultPortion,
  foodFromPortion,
  portionNutrients,
  portionText,
  type Food,
  type Portion,
} from '@/logic/food';

import { AmountPicker } from '../AmountPicker';
import { leftToEat, sourceWords } from '../words';

const food = (key: string) => FOODS.find((f) => f.key === key) as Food;

function Picker({ of, onPortion }: { of: Food; onPortion: (portion: Portion) => void }) {
  const [portion, setPortion] = useState(() => defaultPortion(of));
  return (
    <AmountPicker
      servings={of.servings}
      portion={portion}
      onChange={(next) => {
        setPortion(next);
        onPortion(next);
      }}
    />
  );
}

it('counts servings, then takes a typed weight', async () => {
  const seen = jest.fn<void, [Portion]>();
  await render(<Picker of={food('dosa')} onPortion={seen} />);
  const last = () => seen.mock.lastCall?.[0] as Portion;

  await fireEvent.press(screen.getByLabelText('More'));
  expect(portionText(last())).toBe('1.5 medium dosa, 120 g');

  await fireEvent.press(screen.getByLabelText('Grams'));
  expect(portionText(last())).toBe('120 g');

  const weight = screen.getByLabelText('Weight in grams');
  await fireEvent.changeText(weight, '95');
  expect(last().quantity).toBe(95);
  // Nothing usable typed means nothing to log, never the old number by surprise.
  for (const text of ['', '0', '9999', 'abc']) {
    await fireEvent.changeText(weight, text);
    expect(last().quantity).toBe(0);
  }
  await fireEvent.press(screen.getByLabelText('More'));
  expect(last().quantity).toBe(10);
  expect(screen.getByLabelText('Weight in grams').props.value).toBe('10');
});

it('stays calm on both sides of the target', () => {
  expect(leftToEat(0, 2000)).toBe('About 2,000 left');
  expect(leftToEat(1910, 2000)).toBe('Right around your target');
  expect(leftToEat(2100, 2000)).toBe('Right around your target');
  expect(leftToEat(2400, 2000)).toBe('About 400 over');
});

it('names the source of every food', () => {
  expect(sourceWords(food('rice').source)).toContain('USDA FoodData Central');
  expect(sourceWords(food('paneer').source)).toContain('CoFID 2021');
  expect(sourceWords(food('poha').source)).toContain('27 g parboiled rice');
  for (const { source } of FOODS) expect(sourceWords(source).length).toBeGreaterThan(20);
});

it('can still change an entry after its food was deleted', () => {
  const egg = food('egg');
  const portion: Portion = { serving: { name: 'egg', g: 50 }, quantity: 3 };
  const again = foodFromPortion('my:9', 'Egg', portion, portionNutrients(egg.per100, portion), {
    from: 'you',
  });
  expect(again.per100.kcal).toBeCloseTo(155, 6);
  expect(again.per100.protein).toBeCloseTo(12.6, 6);
  expect(again.servings).toEqual([{ name: 'egg', g: 50 }]);
});
