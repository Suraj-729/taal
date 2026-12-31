import { projector } from '../geo';
import { routeSketch, strides, thin, toSegments } from '../route';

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

describe('running along a route', () => {
  const view = { center: { lat: 0, lng: 0 }, zoom: 10 };
  const at = (lng: number, lat: number, segment = 0) => ({ lng, lat, segment });

  it('takes even strides from start to finish and turns to face the way it goes', () => {
    const steps = strides([at(0, 0), at(0.1, 0), at(0.02, 0)], view, 500, 500, 101);
    expect(steps).toHaveLength(101);
    const [a, b, c] = [steps[0]!, steps[1]!, steps[2]!];
    expect(b.x - a.x).toBeCloseTo(c.x - b.x, 5);
    expect(a.facing).toBe(1);
    expect(steps.at(-1)!.facing).toBe(-1);
    expect(steps.at(-1)!.x).toBeCloseTo(projector(view, 500, 500)(at(0.02, 0)).x, 5);
    expect(steps.filter((step, i) => i > 0 && step.facing !== steps[i - 1]!.facing)).toHaveLength(1);
  });

  it('jumps over a pause, and has nowhere to go without a route', () => {
    const steps = strides([at(0, 0), at(0.01, 0), at(0.09, 0, 1), at(0.1, 0, 1)], view, 500, 500, 50);
    const place = projector(view, 500, 500);
    const [left, right] = [place(at(0.011, 0)).x, place(at(0.089, 0)).x];
    expect(steps.some(({ x }) => x > left && x < right)).toBe(false);
    expect(strides([at(0, 0)], view, 500, 500, 50)).toEqual([]);
  });
});
