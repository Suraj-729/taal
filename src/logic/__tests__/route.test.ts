import { routeSketch, thin, toSegments } from '../route';

const p = (i: number, segment = 0) => ({ lat: 20.46 + i / 5000, lng: 85.88 + (i % 7) / 5000, segment });

it('leaves a gap where the run was paused', () => {
  const route = [p(0), p(1), p(5, 1), p(6, 1), p(9, 2)];
  expect(toSegments(route).map((s) => s.length)).toEqual([2, 2, 1]);
  const sketch = routeSketch(route);
  expect(sketch.match(/M/g)).toHaveLength(2); // a lone point is not a line
});

it('thins a long route but keeps both ends of every segment', () => {
  const route = [...Array.from({ length: 500 }, (_, i) => p(i)), ...Array.from({ length: 500 }, (_, i) => p(i + 600, 1))];
  const few = thin(route, 100);
  expect(few.length).toBeLessThanOrEqual(104);
  for (const kept of [route[0], route[499], route[500], route[999]]) expect(few).toContain(kept);
});

it('stays inside its box and says nothing about where it was', () => {
  const route = Array.from({ length: 30 }, (_, i) => p(i));
  const sketch = routeSketch(route);
  const numbers = sketch.match(/[\d.]+/g)!.map(Number);
  expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...numbers)).toBeLessThanOrEqual(100);
  const moved = route.map((r) => ({ ...r, lng: r.lng + 40 }));
  expect(routeSketch(moved)).toBe(sketch);
});

it('has no sketch for an empty run', () => {
  expect(routeSketch([])).toBe('');
  expect(routeSketch([p(0)])).toBe('');
});
