import type { Series } from '@/logic/progress';

import { compareText, METRIC_WORDS, recordedText } from '../words';

it('compares in round, neutral words', () => {
  expect(compareText('steps', { by: 1199 }, 7)).toBe('About 1,200 more steps a day than the 7 days before');
  expect(compareText('steps', { by: -84 }, 7)).toBe('About 80 fewer steps a day than the 7 days before');
  expect(compareText('kcal', { by: -123 }, 30)).toBe('About 120 kcal a day less than the 30 days before');
  expect(compareText('protein', { by: 6.4 }, 7)).toBe('About 6 g a day more than the 7 days before');
  expect(compareText('water', { by: 250 }, 7)).toBe('About 1 more glass a day than the 7 days before');
  expect(compareText('water', { by: -375 }, 7)).toBe('About 1.5 fewer glasses a day than the 7 days before');
  expect(compareText('run', { by: 2400 }, 7)).toBe('2.40 km more than the 7 days before');
  expect(compareText('kcal', { by: 0 }, 7)).toBe('About the same as the 7 days before');
});

it('says how much is behind a number', () => {
  const series = (recorded: number) => ({ recorded }) as Series;
  expect(recordedText('steps', series(5), 7)).toBe('5 of 7 days');
  expect(recordedText('run', series(1), 7)).toBe('1 day with a run');
  expect(recordedText('water', series(0), 30)).toBe('Nothing here yet');
  expect(METRIC_WORDS.water.format(1625)).toBe('6.5');
});
