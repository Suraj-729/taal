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
