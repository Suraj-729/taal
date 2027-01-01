import { estimateBodyFat } from '../bodyFat';

it('matches the averages of the people the formula was made from', () => {
  // Kulkarni 2013, table 1: average lean mass 44.84 kg for the men and 33.56 kg for the women.
  const man = estimateBodyFat({ kg: 58.6, heightCm: 166, age: 30.1, sex: 'male' });
  const woman = estimateBodyFat({ kg: 54.1, heightCm: 152.6, age: 34.7, sex: 'female' });
  expect(man?.leanKg).toBeCloseTo(44.84, 0);
  expect(woman?.leanKg).toBeCloseTo(33.56, 0);
  expect(woman!.share.low).toBeGreaterThan(man!.share.low);
});

it('gives a range as wide as the paper found', () => {
  const fat = estimateBodyFat({ kg: 65, heightCm: 170, age: 25, sex: 'male' })!;
  expect(fat.leanKg).toBeCloseTo(48.87, 1);
  expect(fat.fatKg.low).toBeCloseTo(12.0, 1);
  expect(fat.fatKg.high).toBeCloseTo(19.7, 1);
  expect(fat.fatKg.high - fat.fatKg.low).toBeCloseTo(7.7, 5);
  expect(fat.share.low).toBeCloseTo(fat.fatKg.low / 65, 10);
});

it('says nothing for children, for underweight people or outside what was measured', () => {
  const body = { kg: 65, heightCm: 170, age: 25, sex: 'male' } as const;
  expect(estimateBodyFat({ ...body, age: 17 })).toBeNull();
  expect(estimateBodyFat({ ...body, age: 80 })).toBeNull();
  expect(estimateBodyFat({ ...body, kg: 53 })).toBeNull(); // BMI 18.3
  expect(estimateBodyFat({ ...body, kg: 54 })).not.toBeNull(); // BMI 18.7
  expect(estimateBodyFat({ ...body, kg: 130 })).toBeNull(); // BMI 45
});

it('never goes below what a body needs', () => {
  for (let kg = 45; kg < 120; kg += 2.5) {
    for (const sex of ['male', 'female'] as const) {
      for (const heightCm of [150, 165, 180, 200]) {
        const fat = estimateBodyFat({ kg, heightCm, age: 20, sex });
        if (!fat) continue;
        expect(fat.fatKg.low).toBeGreaterThanOrEqual(kg * 0.03);
        expect(fat.fatKg.high).toBeGreaterThanOrEqual(fat.fatKg.low);
        expect(fat.share.high).toBeLessThan(0.75);
      }
    }
  }
});
