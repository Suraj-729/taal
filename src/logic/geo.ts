export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6_371_008.8;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in metres. */
export function metresBetween(a: LatLng, b: LatLng): number {
  const half =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(half)));
}

/** Where a map looks. MapLibre's world is 512 points wide at zoom 0 and doubles with each level. */
export interface MapView {
  center: LatLng;
  zoom: number;
}

const WORLD = 512;

function mercator({ lat, lng }: LatLng): { x: number; y: number } {
  const sin = Math.sin(rad(lat));
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) };
}

function unmercator(x: number, y: number): LatLng {
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
  return { lat, lng: x * 360 - 180 };
}

/** The closest view that keeps every point inside a box, with room to spare on each side. */
export function fitView(
  points: readonly LatLng[],
  width: number,
  height: number,
  padding: number,
  maxZoom = 17,
): MapView | null {
  if (points.length === 0) return null;
  const all = points.map(mercator);
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  // A loop, not Math.min(...xs): a long run has more points than a call can take arguments.
  const range = (values: readonly number[]) =>
    values.reduce(
      ([low, high], value) => [Math.min(low, value), Math.max(high, value)] as const,
      [Infinity, -Infinity] as const,
    );
  const [left, right] = range(xs);
  const [top, bottom] = range(ys);
  const scale = Math.min(
    (width - 2 * padding) / Math.max(right - left, 1e-12),
    (height - 2 * padding) / Math.max(bottom - top, 1e-12),
  );
  return {
    center: unmercator((left + right) / 2, (top + bottom) / 2),
    zoom: Math.min(maxZoom, Math.max(0, Math.log2(scale / WORLD))),
  };
}

/** Turns places into points on a box that shows the given view, exactly as the map does. */
export function projector(view: MapView, width: number, height: number) {
  const scale = WORLD * 2 ** view.zoom;
  const middle = mercator(view.center);
  return (place: LatLng) => {
    const { x, y } = mercator(place);
    return { x: (x - middle.x) * scale + width / 2, y: (y - middle.y) * scale + height / 2 };
  };
}
