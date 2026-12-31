import { metresBetween, type LatLng } from './geo';
import { smooth, smoothed, type Smoother } from './smooth';

/** The rules that decide which GPS readings count. */
export const GPS_RULES = {
  /** Readings less certain than this are dropped. */
  maxAccuracyM: 25,
  /** Faster than anyone runs, so the reading must be wrong. */
  maxSpeedMps: 10,
  /** Smaller moves are GPS wobble. The bar rises when the phone is less certain. */
  minMoveM: 3,
  minMoveShare: 0.5,
  /** Slower than this for stillMs means standing still. */
  stillMps: 0.5,
  stillMs: 10_000,
  paceWindowMs: 25_000,
} as const;

/** The first point of a stretch anchors everything after it, so it is worth a short wait. */
const FIRST_POINT = { accuracyM: 15, waitMs: 10_000 } as const;
/** Leaving an auto-pause needs clear movement, or a drifting signal would end it. */
const MOVING_AGAIN = { mps: 0.8, overMs: 4000, metres: 5, surelyMetres: 15 } as const;
/** About where people switch from walking to running (7.2 km/h). Decides which calorie rule applies. */
const RUNNING_MPS = 2;
const RUNNING_NEEDS_MS = 5000;
const PACE_GOES_STALE_MS = 10_000;
const PACE_NEEDS_M = 10;

export interface Fix extends LatLng {
  /** When it was measured, in epoch milliseconds. */
  at: number;
  /** Radius of uncertainty in metres. Null when the phone doesn't say. */
  accuracy: number | null;
  /** The phone's own speed reading in m/s. Null when it doesn't give one. */
  speed: number | null;
}

/** A counted reading. Totals are carried on every point, so the last one is all a restart needs. */
export interface RunPoint extends LatLng {
  seq: number;
  at: number;
  accuracy: number;
  /** Goes up after each manual pause. The route has a gap between segments. */
  segment: number;
  distanceM: number;
  /** The part of distanceM covered at running speed. The rest was walked. */
  runM: number;
  movingMs: number;
}

export interface Track {
  startedAt: number;
  pausedMs: number;
  pause: { kind: 'manual' | 'auto'; since: number } | null;
  segment: number;
  segmentSince: number;
  last: RunPoint | null;
  /** Counted points inside the pace window. */
  recent: readonly RunPoint[];
  /** Usable readings, smoothed, counted or not, back just far enough to notice standing still. */
  trail: readonly Fix[];
  smoother: Smoother | null;
  /** Longest stretch without a usable reading while recording. */
  longestGapMs: number;
}

/** What became of a reading. */
export type Verdict = 'counted' | 'still' | 'weak' | 'jump' | 'stale' | 'paused';

export interface Taken {
  track: Track;
  verdict: Verdict;
  /** Set when the reading counted and has to be saved. */
  point: RunPoint | null;
}

export function startTrack(startedAt: number): Track {
  return {
    startedAt,
    pausedMs: 0,
    pause: null,
    segment: 0,
    segmentSince: startedAt,
    last: null,
    recent: [],
    trail: [],
    smoother: null,
    longestGapMs: 0,
  };
}

/** Rebuilds an interrupted run from its last saved point. It comes back paused at that moment. */
export function restoreTrack(startedAt: number, last: RunPoint | null): Track {
  const since = last?.at ?? startedAt;
  return {
    ...startTrack(startedAt),
    pausedMs: last ? last.at - startedAt - last.movingMs : 0,
    pause: { kind: 'manual', since },
    segment: last?.segment ?? 0,
    segmentSince: since,
    last,
  };
}

/** Clock time since the start, minus every pause. */
export function movingMs(track: Track, now: number): number {
  return Math.max(0, (track.pause?.since ?? now) - track.startedAt - track.pausedMs);
}

export function pauseTrack(track: Track, now: number): Track {
  // Pausing while already standing still keeps the earlier moment.
  return { ...track, pause: { kind: 'manual', since: track.pause?.since ?? now } };
}

export function resumeTrack(track: Track, now: number): Track {
  if (!track.pause) return track;
  return {
    ...track,
    pausedMs: track.pausedMs + Math.max(0, now - track.pause.since),
    pause: null,
    segment: track.segment + 1,
    segmentSince: now,
    recent: [],
    trail: [],
    smoother: null,
  };
}

const speed = (metres: number, ms: number) => (ms > 0 ? metres / (ms / 1000) : Infinity);

/** Keeps one reading older than the window, so the window is always fully covered. */
function trimTrail(trail: readonly Fix[], at: number): readonly Fix[] {
  let from = 0;
  while (from + 1 < trail.length && at - trail[from + 1]!.at >= GPS_RULES.stillMs) from += 1;
  return trail.slice(from);
}

function count(track: Track, fix: Fix, accuracy: number, moved: number): Taken {
  const before = track.last;
  const distanceM = (before?.distanceM ?? 0) + moved;
  const moving = Math.max(before?.movingMs ?? 0, movingMs(track, fix.at));
  const recent = track.recent.filter((p) => moving - p.movingMs <= GPS_RULES.paceWindowMs);
  const from = recent[0];
  const window = from ? moving - from.movingMs : 0;
  // Until the window has enough in it, go by the phone's own reading, or count it as walking.
  const pace =
    from && window >= RUNNING_NEEDS_MS ? speed(distanceM - from.distanceM, window) : (fix.speed ?? 0);
  const running = pace >= RUNNING_MPS;
  const point: RunPoint = {
    seq: (before?.seq ?? -1) + 1,
    at: fix.at,
    lat: fix.lat,
    lng: fix.lng,
    accuracy,
    segment: track.segment,
    distanceM,
    runM: (before?.runM ?? 0) + (running ? moved : 0),
    movingMs: moving,
  };
  return { track: { ...track, last: point, recent: [...recent, point] }, verdict: 'counted', point };
}

/** Decides what one GPS reading means for the run. */
export function takeFix(current: Track, raw: Fix): Taken {
  const skip = (verdict: Verdict, track = current): Taken => ({ track, verdict, point: null });
  const { at, accuracy, speed: reported } = raw;

  if (current.pause?.kind === 'manual') return skip('paused');
  const newest = current.trail.at(-1)?.at;
  if (at < current.segmentSince || (newest !== undefined && at <= newest)) return skip('stale');
  if (accuracy === null || accuracy > GPS_RULES.maxAccuracyM) return skip('weak');

  const from = current.last?.segment === current.segment ? current.last : null;
  if (from && speed(metresBetween(from, raw), at - from.at) > GPS_RULES.maxSpeedMps) {
    return skip('jump');
  }

  const smoother = smooth(current.smoother, raw, at, accuracy);
  const fix: Fix = { ...raw, ...smoothed(smoother) };
  const usable: Track = {
    ...current,
    smoother,
    trail: trimTrail([...current.trail, fix], at),
    longestGapMs: Math.max(current.longestGapMs, at - (newest ?? current.segmentSince)),
  };

  if (!from) {
    const canWait = at - current.segmentSince < FIRST_POINT.waitMs;
    if (accuracy > FIRST_POINT.accuracyM && canWait) return skip('weak');
    return count(usable, fix, accuracy, 0);
  }

  const moved = metresBetween(from, fix);

  if (usable.pause) {
    const { since } = usable.pause;
    const earlier = usable.trail.findLast((f) => at - f.at >= MOVING_AGAIN.overMs);
    const moving =
      earlier !== undefined &&
      // Some phones always report 0, so a long enough move counts whatever the reading says.
      (reported === null || reported >= GPS_RULES.stillMps || moved >= MOVING_AGAIN.surelyMetres) &&
      moved >= MOVING_AGAIN.metres &&
      speed(metresBetween(earlier, fix), at - earlier.at) >= MOVING_AGAIN.mps;
    if (!moving) return skip('still', usable);
    const resumedAt = Math.max(since, earlier.at);
    const resumed = { ...usable, pause: null, pausedMs: usable.pausedMs + resumedAt - since };
    return count(resumed, fix, accuracy, moved);
  }

  const oldest = usable.trail[0]!;
  const watched = at - oldest.at;
  if (watched >= GPS_RULES.stillMs) {
    // The furthest point reached, not the end point, so turning around never looks like stopping.
    const reach = Math.max(...usable.trail.map((f) => metresBetween(oldest, f)));
    const slowest = (GPS_RULES.stillMps * watched) / 1000;
    // The phone's speed reading is steadier than positions, so it gets twice the room to drift.
    const known = usable.trail.every((f) => f.speed !== null);
    const slow = usable.trail.every((f) => f.speed !== null && f.speed < GPS_RULES.stillMps);
    const allowed = known ? (slow ? 2 * slowest : 0) : slowest;
    if (reach < allowed) {
      return skip('still', {
        ...usable,
        pause: { kind: 'auto', since: Math.max(oldest.at, from.at) },
        recent: [],
      });
    }
  }

  if (moved < Math.max(GPS_RULES.minMoveM, accuracy * GPS_RULES.minMoveShare)) {
    return skip('still', usable);
  }
  return count(usable, fix, accuracy, moved);
}

/** Seconds per km over the last moments, or null when there isn't enough to say. */
export function currentPace(track: Track, now: number): number | null {
  const first = track.recent[0];
  const last = track.recent.at(-1);
  if (!first || !last || track.pause) return null;
  if (movingMs(track, now) - last.movingMs > PACE_GOES_STALE_MS) return null;
  const metres = last.distanceM - first.distanceM;
  return metres < PACE_NEEDS_M ? null : paceOf(metres, last.movingMs - first.movingMs);
}

/** Seconds per km. Null for distances too short to mean anything. */
export function averagePace(distanceM: number, ms: number): number | null {
  return distanceM < 50 ? null : paceOf(distanceM, ms);
}

const paceOf = (metres: number, ms: number) => ms / metres;

export interface Split {
  /** Metres in this split: 1000, or less for the last one. */
  metres: number;
  ms: number;
  /** Seconds per km. */
  pace: number;
}

/** Time for each full km, then whatever is left over. */
export function buildSplits(points: readonly RunPoint[]): Split[] {
  const splits: Split[] = [];
  let startM = 0;
  let startMs = 0;
  const add = (endM: number, endMs: number) => {
    const metres = endM - startM;
    const ms = endMs - startMs;
    splits.push({ metres, ms, pace: paceOf(metres, ms) });
    startM = endM;
    startMs = endMs;
  };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    while (b.distanceM >= startM + 1000) {
      const mark = startM + 1000;
      const share = (mark - a.distanceM) / (b.distanceM - a.distanceM);
      add(mark, a.movingMs + share * (b.movingMs - a.movingMs));
    }
  }
  const last = points.at(-1);
  if (last && last.distanceM - startM >= 50) add(last.distanceM, last.movingMs);
  return splits;
}

/** The quickest full km, in milliseconds. Zero when the run never reached one. */
export function fastestKmMs(points: readonly RunPoint[]): number {
  const full = buildSplits(points).filter((split) => split.metres > 999.5);
  return full.length === 0 ? 0 : Math.round(Math.min(...full.map((split) => split.ms)));
}

/** Cut, never rounded up, so 5.00 only shows once 5 km are really done. */
export function formatKm(metres: number): string {
  return (Math.floor(metres / 10 + 1e-6) / 100).toFixed(2);
}

export function formatDuration(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
}

/** Minutes and seconds per km. A dash when there is no pace, or it is slower than an hour a km. */
export function formatPace(secondsPerKm: number | null): string {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm >= 3600) return '–';
  return formatDuration(Math.round(secondsPerKm) * 1000);
}
