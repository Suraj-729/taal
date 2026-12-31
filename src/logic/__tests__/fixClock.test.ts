import { createFixClock } from '../fixClock';

it('passes normal readings through, even when they arrive a little late', () => {
  const clock = createFixClock();
  expect(clock(1000, 1200)).toBe(1000);
  expect(clock(2000, 7000)).toBe(2000);
});

it('drops a leftover reading and carries on with fresh ones', () => {
  const clock = createFixClock();
  expect(clock(0, 600_000)).toBeNull();
  expect(clock(600_500, 601_000)).toBe(600_500);
});

it('works on a phone whose clock is five minutes off, either way', () => {
  for (const off of [300_000, -300_000]) {
    const clock = createFixClock();
    const times = [1, 2, 3, 4].map((s) => clock(s * 1000, s * 1000 + off + 200));
    expect(times.slice(0, 2)).toEqual([null, null]);
    expect(times[2]).toBe(3000 + off + 200);
    expect(times[3]).toBe(4000 + off + 200);
  }
});
