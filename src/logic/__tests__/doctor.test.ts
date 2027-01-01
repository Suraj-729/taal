import { doctorHtml, escapeHtml } from '@/features/doctor/html';

import type { Diary } from '../cycle';
import { shiftDay } from '../dates';
import { firstDayOf, makeDoctorPage, PARTS, type DoctorInput, type Part } from '../doctor';
import type { DayStats } from '../progress';

const today = '2027-01-01';
const stats = (day: string, patch: Partial<DayStats>): DayStats => ({
  day, steps: null, runM: null, kcal: null, protein: null, fibre: null, waterMl: null, ...patch,
});
const period = (start: string) => Object.fromEntries([0, 1, 2, 3].map((i) => [shiftDay(start, i), { flow: 'medium' as const }]));
const diary: Diary = {
  ...period('2026-05-01'), ...period('2026-08-20'), ...period('2026-10-01'), ...period('2026-11-25'),
  '2026-12-20': { symptoms: ['tired', 'hair-growth'] }, '2026-12-21': { symptoms: ['tired'] },
};
const input = (patch: Partial<DoctorInput> = {}): DoctorInput => ({
  today, stretch: 6, name: 'Test', age: 25, heightCm: 160, heightUnit: 'cm', weightUnit: 'kg',
  parts: new Set<Part>(PARTS), diary,
  days: [
    stats('2026-12-30', { steps: 4000, kcal: 1800, protein: 50, fibre: 20 }),
    stats('2026-12-31', { steps: 6000, runM: 2500, kcal: 2200, protein: 70, fibre: 30 }),
    stats('2026-01-05', { steps: 99999, kcal: 9000, protein: 1, fibre: 1 }),
  ],
  weights: [{ day: '2026-12-31', kg: 60 }, { day: '2026-09-01', kg: 62 }, { day: '2026-02-01', kg: 70 }],
  questions: '', ...patch,
});
const facts = (part: Part, patch?: Partial<DoctorInput>) =>
  Object.fromEntries((makeDoctorPage(input(patch)).sections.find((s) => s.part === part)?.facts ?? []).map((f) => [f.label, f.value]));

it('reports the stretch that was picked and nothing before it', () => {
  expect(firstDayOf(today, 3)).toBe('2026-10-03');
  expect(facts('activity')).toEqual({ 'Steps on an average day': '5,000, from 2 days', 'Recorded runs and walks': '2.5 km on 1 day' });
  expect(facts('food')).toMatchObject({ 'Days with food written down': '2', 'Energy on those days': 'about 2,000 kcal', Protein: 'about 60 g' });
  expect(facts('weight')).toEqual({ Latest: '60.0 kg on 31 Dec 2026', 'First in this stretch': '62.0 kg on 1 Sep 2026', BMI: '23.4' });
});

it('says how long cycles were, without saying what that means', () => {
  expect(facts('cycle')).toEqual({
    'Last period began': '25 Nov 2026, 37 days ago',
    'Finished cycles': '3',
    'Cycle length': '42 to 111 days',
    'Middle cycle': '55 days',
    'Length of a period': '4 days',
  });
  const html = doctorHtml(makeDoctorPage(input()));
  expect(html).toContain('Tired: <strong>2 days</strong>');
  for (const word of [/PCO[SD]/i, /PMOS/i, /irregular/i, /abnormal/i, /normal range/i, /overweight/i, /insulin/i]) expect(html).not.toMatch(word);
});

it('has only the parts that were asked for and have something to say', () => {
  expect(makeDoctorPage(input({ parts: new Set<Part>(['food']) })).sections.map((s) => s.part)).toEqual(['food']);
  expect(makeDoctorPage(input({ diary: null, days: [], parts: new Set<Part>(['cycle', 'food', 'activity']) })).sections).toEqual([]);
  expect(makeDoctorPage(input({ diary: {} })).sections.map((s) => s.part)).toEqual(['activity', 'food', 'weight']);
});

it('lets nothing that was typed turn into markup', () => {
  expect(escapeHtml(`<b a="1">&'`)).toBe('&lt;b a=&quot;1&quot;&gt;&amp;&#39;');
  const html = doctorHtml(makeDoctorPage(input({ name: '<img src=x onerror=alert(1)>', questions: '  </p><script>x</script>  ' })));
  expect(html).not.toMatch(/<img|<script/);
  expect(html).toContain('&lt;/p&gt;&lt;script&gt;');
});

it('keeps the question short enough for the page', () => {
  expect(makeDoctorPage(input({ questions: 'a'.repeat(5000) })).questions).toHaveLength(600);
  expect(doctorHtml(makeDoctorPage(input()))).not.toContain('What I want to ask');
});
