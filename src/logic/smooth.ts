import type { LatLng } from './geo';

/**
 * A Kalman filter that assumes people keep moving the way they were moving. GPS wobbles from
 * side to side, and adding up every wobble makes a route look longer than it was. The filter
 * leans on a reading less when the phone says it is less certain.
 */
export interface Smoother {
  origin: LatLng;
  at: number;
  /** Metres east and north of the origin. */
  x: number;
  y: number;
  /** Metres per second. */
  vx: number;
  vy: number;
  /** How unsure the filter is: position, position with speed, speed. The same for both axes. */
  pp: number;
  pv: number;
  vv: number;
}

/** How quickly people change speed or direction, in m/s². */
const AGILITY = 0.5;
/** Unsure of the speed at first: it could be anything up to a sprint. */
const FIRST_SPEED_SD = 3;
/** After a long gap the old speed says nothing, so the filter starts again. */
const RESTART_AFTER_MS = 10_000;

const M_PER_DEGREE = 111_195;
const lngScale = (origin: LatLng) => M_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180);

export function smoothed(s: Smoother): LatLng {
  return { lat: s.origin.lat + s.y / M_PER_DEGREE, lng: s.origin.lng + s.x / lngScale(s.origin) };
}

function begin(place: LatLng, at: number, noise: number): Smoother {
  return {
    origin: { lat: place.lat, lng: place.lng },
    at,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    pp: noise,
    pv: 0,
    vv: FIRST_SPEED_SD ** 2,
  };
}

export function smooth(
  before: Smoother | null,
  place: LatLng,
  at: number,
  accuracyM: number,
): Smoother {
  const noise = Math.max(1, accuracyM) ** 2;
  if (!before || at - before.at > RESTART_AFTER_MS) return begin(place, at, noise);

  const t = (at - before.at) / 1000;
  const q = AGILITY ** 2;
  // Where they should be by now, and how much less sure that is.
  const px = before.x + before.vx * t;
  const py = before.y + before.vy * t;
  const pp = before.pp + 2 * t * before.pv + t * t * before.vv + (q * t ** 4) / 4;
  const pv = before.pv + t * before.vv + (q * t ** 3) / 2;
  const vv = before.vv + q * t * t;

  // Move part of the way towards the reading.
  const gainP = pp / (pp + noise);
  const gainV = pv / (pp + noise);
  const missX = (place.lng - before.origin.lng) * lngScale(before.origin) - px;
  const missY = (place.lat - before.origin.lat) * M_PER_DEGREE - py;
  return {
    origin: before.origin,
    at,
    x: px + gainP * missX,
    y: py + gainP * missY,
    vx: before.vx + gainV * missX,
    vy: before.vy + gainV * missY,
    pp: (1 - gainP) * pp,
    pv: (1 - gainP) * pv,
    vv: vv - gainV * pv,
  };
}
