import { fitView, projector, type LatLng, type MapView } from './geo';

interface RoutePoint extends LatLng {
  segment: number;
}

/** Splits a route where recording was paused, so no line is drawn across the gap. */
export function toSegments<T extends RoutePoint>(points: readonly T[]): T[][] {
  const segments: T[][] = [];
  let current: number | null = null;
  for (const point of points) {
    if (point.segment !== current) {
      segments.push([]);
      current = point.segment;
    }
    segments.at(-1)!.push(point);
  }
  return segments;
}

/** Keeps the first and last point of every segment and thins out the rest evenly. */
export function thin<T extends RoutePoint>(points: readonly T[], most: number): T[] {
  if (points.length <= most) return [...points];
  const every = Math.ceil(points.length / most);
  return points.filter(
    (p, i) =>
      i % every === 0 ||
      points[i + 1]?.segment !== p.segment ||
      points[i - 1]?.segment !== p.segment,
  );
}

/** The route as an SVG path, placed exactly where a map showing the same view would put it. */
export function routePath(
  points: readonly RoutePoint[],
  view: MapView,
  width: number,
  height: number,
): string {
  const place = projector(view, width, height);
  return toSegments(points)
    .filter((segment) => segment.length > 1)
    .map((segment) =>
      segment
        .map((point, i) => {
          const { x, y } = place(point);
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(''),
    )
    .join('');
}

export const SKETCH_SIZE = 100;
const SKETCH_POINTS = 80;
const SKETCH_PADDING = 8;

/** A small version of the route for lists. It holds a shape, not a place. */
export function routeSketch(points: readonly RoutePoint[]): string {
  const view = fitView(points, SKETCH_SIZE, SKETCH_SIZE, SKETCH_PADDING, Infinity);
  return view ? routePath(thin(points, SKETCH_POINTS), view, SKETCH_SIZE, SKETCH_SIZE) : '';
}

export interface Stride {
  x: number;
  y: number;
  /** 1 when heading right, -1 when heading left. */
  facing: 1 | -1;
}

/** Turning for less than this share of the box is a wobble, not a change of direction. */
const TURN = 0.01;

/**
 * Evenly spaced places along the drawn route, for something to run past. Gaps where recording was
 * paused take no time, just like in the drawn line.
 */
export function strides(
  points: readonly RoutePoint[],
  view: MapView,
  width: number,
  height: number,
  count: number,
): Stride[] {
  const place = projector(view, width, height);
  const legs: { from: { x: number; y: number }; to: { x: number; y: number }; start: number; length: number }[] = [];
  let total = 0;
  for (const segment of toSegments(points)) {
    const spots = segment.map(place);
    for (let i = 1; i < spots.length; i++) {
      const [from, to] = [spots[i - 1]!, spots[i]!];
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length === 0) continue;
      legs.push({ from, to, start: total, length });
      total += length;
    }
  }
  if (total === 0) return [];

  const places: { x: number; y: number }[] = [];
  let leg = 0;
  for (let i = 0; i < count; i++) {
    const along = (total * i) / (count - 1);
    while (leg < legs.length - 1 && legs[leg + 1]!.start <= along) leg += 1;
    const { from, to, start, length } = legs[leg]!;
    const share = Math.min(1, (along - start) / length);
    places.push({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
  }

  // Look a little ahead and behind, so a wiggle in the line doesn't make it spin.
  const look = Math.max(1, Math.round(count * 0.03));
  let facing: 1 | -1 = 1;
  const first = places.find(({ x }) => Math.abs(x - places[0]!.x) > width * TURN);
  if (first && first.x < places[0]!.x) facing = -1;
  return places.map((spot, i) => {
    const across = places[Math.min(count - 1, i + look)]!.x - places[Math.max(0, i - look)]!.x;
    if (Math.abs(across) > width * TURN) facing = across > 0 ? 1 : -1;
    return { ...spot, facing };
  });
}
