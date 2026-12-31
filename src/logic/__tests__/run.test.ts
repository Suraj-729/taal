import {
  averagePace,
  buildSplits,
  currentPace,
  formatDuration,
  formatKm,
  formatPace,
  movingMs,
  pauseTrack,
  restoreTrack,
  resumeTrack,
  startTrack,
  takeFix,
  type Fix,
  type RunPoint,
  type Track,
  type Verdict,
} from '../run';

const LAT = 20.4625;
const LNG = 85.883;
const M = 1 / 111_195;

/** A reading some metres north and east of the start. */
const fix = (s: number, north: number, more: Partial<Fix> & { east?: number } = {}): Fix => {
  const { east = 0, ...rest } = more;
  return {
    at: s * 1000,
    lat: LAT + north * M,
    lng: LNG + (east * M) / Math.cos((LAT * Math.PI) / 180),
    accuracy: 5,
    speed: null,
    ...rest,
  };
};

function feed(track: Track, fixes: readonly Fix[]) {
  const points: RunPoint[] = [];
  const verdicts: Verdict[] = [];
  let now = track;
  for (const f of fixes) {
    const taken = takeFix(now, f);
    now = taken.track;
    verdicts.push(taken.verdict);
    if (taken.point) points.push(taken.point);
  }
  return { track: now, points, verdicts };
}

/** Straight north at a steady speed, one reading a second. */
const walk = (fromS: number, seconds: number, mps: number, fromM = 0, more: Partial<Fix> = {}) =>
  Array.from({ length: seconds }, (_, i) => fix(fromS + i, fromM + i * mps, more));

/** Repeatable noise, so a failure can be looked into. */
function random(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
  return () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
}

describe('which readings count', () => {
  it('measures a steady run', () => {
    const { track } = feed(startTrack(0), walk(0, 601, 3));
    expect(track.last?.distanceM).toBeGreaterThan(1790);
    expect(track.last?.distanceM).toBeLessThan(1810);
    expect(movingMs(track, 600_000)).toBe(600_000);
  });

  it('drops readings worse than 25 m, or with no accuracy at all', () => {
    const { track, verdicts } = feed(startTrack(0), [
      fix(0, 0),
      fix(1, 40, { accuracy: 26 }),
      fix(2, 40, { accuracy: null }),
      fix(3, 9),
    ]);
    expect(verdicts).toEqual(['counted', 'weak', 'weak', 'counted']);
    expect(track.last?.distanceM).toBeLessThan(12);
  });

  it('drops impossible jumps and carries on from the real route', () => {
    const steady = walk(0, 60, 3);
    const spiked = steady.map((f, i) => (i === 30 ? fix(30, 500) : f));
    const { track, verdicts } = feed(startTrack(0), spiked);
    expect(verdicts[30]).toBe('jump');
    expect(track.last?.distanceM).toBeCloseTo(feed(startTrack(0), steady).track.last!.distanceM, -1);
  });

  it('ignores moves under 3 m, but a slow walk still adds up', () => {
    const { track, verdicts } = feed(startTrack(0), walk(0, 301, 1));
    expect(verdicts.filter((v) => v === 'still').length).toBeGreaterThan(100);
    expect(track.last?.distanceM).toBeGreaterThan(290);
    expect(track.last?.distanceM).toBeLessThan(305);
  });

  it('ignores old and repeated readings', () => {
    const { verdicts } = feed(startTrack(10_000), [fix(5, 0), fix(10, 0), fix(10, 5), fix(9, 5)]);
    expect(verdicts).toEqual(['stale', 'counted', 'stale', 'stale']);
  });

  it('waits a little for a good first point, then takes what it can get', () => {
    const { verdicts } = feed(startTrack(0), [
      fix(1, 0, { accuracy: 22 }),
      fix(5, 0, { accuracy: 22 }),
      fix(10, 0, { accuracy: 22 }),
    ]);
    expect(verdicts).toEqual(['weak', 'weak', 'counted']);
  });

  it('remembers the longest stretch without GPS and joins across it', () => {
    const { track } = feed(startTrack(0), [...walk(0, 30, 3), ...walk(120, 30, 3, 360)]);
    expect(track.longestGapMs).toBe(91_000);
    expect(track.last?.distanceM).toBeGreaterThan(435);
    expect(track.last?.distanceM).toBeLessThan(455);
    expect(movingMs(track, 149_000)).toBe(149_000);
  });
});

describe('accuracy with wobbly GPS', () => {
  /** Wobble that drifts slowly, the way real GPS does. */
  function wobbly(seconds: number, mps: number, seed: number): Fix[] {
    const next = random(seed);
    let x = 3 * next();
    let y = 3 * next();
    return Array.from({ length: seconds }, (_, i) => {
      x = 0.98 * x + 0.6 * next();
      y = 0.98 * y + 0.6 * next();
      const said = Math.max(0, mps + 0.2 * next());
      return fix(i, i * mps + y + 0.3 * next(), { east: x + 0.3 * next(), speed: said });
    });
  }
  const typical = (seconds: number, mps: number) => {
    const all = Array.from({ length: 21 }, (_, seed) => {
      const { track } = feed(startTrack(0), wobbly(seconds, mps, seed + 1));
      return track.last!.distanceM / ((seconds - 1) * mps);
    }).sort((a, b) => a - b);
    return all[10]!;
  };

  it('keeps a 1 km walk within 5%', () => {
    expect(Math.abs(typical(741, 1.35) - 1)).toBeLessThan(0.05);
  });

  it('keeps a 3 km run within 5%', () => {
    expect(Math.abs(typical(1001, 3) - 1)).toBeLessThan(0.05);
  });

  it('adds almost nothing while standing at a crossing for five minutes', () => {
    const { track } = feed(startTrack(0), wobbly(300, 0, 7));
    expect(track.pause?.kind).toBe('auto');
    expect(track.last?.distanceM ?? 0).toBeLessThan(15);
  });
});

describe('pausing', () => {
  it('auto-pauses after 10 s of standing still and gives that time back', () => {
    const { track } = feed(startTrack(0), [...walk(0, 60, 3), ...walk(60, 40, 0, 177)]);
    expect(track.pause?.kind).toBe('auto');
    const moving = movingMs(track, 100_000) / 1000;
    expect(moving).toBeGreaterThanOrEqual(58);
    expect(moving).toBeLessThanOrEqual(66);
  });

  it('starts again by itself without losing the distance', () => {
    const { track } = feed(startTrack(0), [
      ...walk(0, 60, 3),
      ...walk(60, 60, 0, 177),
      ...walk(120, 60, 3, 177),
    ]);
    expect(track.pause).toBeNull();
    expect(track.last?.distanceM).toBeGreaterThan(345);
    expect(track.last?.distanceM).toBeLessThan(362);
    const moving = movingMs(track, 179_000) / 1000;
    expect(moving).toBeGreaterThan(112);
    expect(moving).toBeLessThan(128);
  });

  it('does not mistake turning around for stopping', () => {
    const out = walk(0, 6, 3);
    const back = Array.from({ length: 6 }, (_, i) => fix(6 + i, 15 - i * 3));
    expect(feed(startTrack(0), [...out, ...back]).track.pause).toBeNull();
  });

  it('works on phones that always say speed 0', () => {
    const { track } = feed(startTrack(0), walk(0, 600, 1.35, 0, { speed: 0 }));
    expect(track.last?.distanceM).toBeGreaterThan(780);
    expect(movingMs(track, 599_000)).toBeGreaterThan(570_000);
  });

  it('leaves out everything between a manual pause and resume', () => {
    let { track } = feed(startTrack(0), walk(0, 61, 3));
    const before = track.last!.distanceM;
    track = pauseTrack(track, 60_000);
    const during = takeFix(track, fix(90, 400));
    expect(during.verdict).toBe('paused');
    track = resumeTrack(during.track, 300_000);
    const after = feed(track, walk(300, 11, 3, 900));
    expect(after.points[0]).toMatchObject({ segment: 1, distanceM: before });
    expect(after.track.last!.distanceM - before).toBeLessThan(33);
    expect(movingMs(after.track, 310_000)).toBe(70_000);
  });

  it('keeps the earlier moment when pausing by hand while auto-paused', () => {
    const { track } = feed(startTrack(0), [...walk(0, 30, 3), ...walk(30, 30, 0, 87)]);
    const since = track.pause!.since;
    expect(pauseTrack(track, 60_000).pause).toEqual({ kind: 'manual', since });
  });
});

it('comes back from a crash exactly where the last saved point was', () => {
  const { track, points } = feed(startTrack(0), [
    ...walk(0, 60, 3),
    ...walk(60, 40, 0, 177),
    ...walk(100, 30, 3, 177),
  ]);
  const last = points.at(-1)!;
  const back = restoreTrack(0, last);
  expect(movingMs(back, 9_999_999)).toBe(last.movingMs);
  expect(back.last?.distanceM).toBe(track.last?.distanceM);

  const resumed = feed(resumeTrack(back, 1_000_000), walk(1000, 11, 3, 5000));
  expect(resumed.points[0]?.seq).toBe(last.seq + 1);
  expect(resumed.track.last!.distanceM - last.distanceM).toBeLessThan(33);
  expect(movingMs(resumed.track, 1_010_000)).toBe(last.movingMs + 10_000);
});

it('comes back from a crash before the first point too', () => {
  const back = restoreTrack(5000, null);
  expect(movingMs(back, 60_000)).toBe(0);
  expect(movingMs(resumeTrack(back, 60_000), 61_000)).toBe(1000);
});

it('tells running from walking, so each gets its own calorie rule', () => {
  const { track } = feed(startTrack(0), [...walk(0, 301, 1.4), ...walk(301, 300, 3, 423)]);
  const { runM, distanceM } = track.last!;
  expect(runM).toBeGreaterThan(830);
  expect(runM).toBeLessThan(905);
  expect(distanceM - runM).toBeGreaterThan(410);
});

describe('pace', () => {
  it('follows the last half minute, not the whole run', () => {
    const { track } = feed(startTrack(0), [...walk(0, 300, 2.5), ...walk(300, 60, 4, 751.5)]);
    expect(currentPace(track, 359_000)).toBeCloseTo(250, -1);
    expect(averagePace(track.last!.distanceM, 359_000)).toBeGreaterThan(350);
  });

  it('says nothing when there is nothing to say', () => {
    const { track } = feed(startTrack(0), walk(0, 30, 3));
    expect(currentPace(track, 60_000)).toBeNull(); // GPS went quiet
    expect(currentPace(pauseTrack(track, 30_000), 30_000)).toBeNull();
    expect(currentPace(startTrack(0), 5000)).toBeNull();
    expect(averagePace(20, 5000)).toBeNull();
  });
});

describe('splits', () => {
  const point = (distanceM: number, movingMs: number): RunPoint => ({
    seq: 0, at: 0, lat: 0, lng: 0, accuracy: 5, segment: 0, runM: 0, distanceM, movingMs,
  });

  it('times each km to the metre and keeps the rest', () => {
    const splits = buildSplits([point(0, 0), point(900, 270_000), point(1100, 330_000), point(2400, 850_000)]);
    expect(splits.map((s) => Math.round(s.metres))).toEqual([1000, 1000, 400]);
    expect(splits.map((s) => s.ms)).toEqual([300_000, 390_000, 160_000]);
    expect(splits[2]?.pace).toBeCloseTo(400);
  });

  it('handles several km inside one GPS gap', () => {
    const splits = buildSplits([point(0, 0), point(3000, 900_000)]);
    expect(splits.map((s) => s.ms)).toEqual([300_000, 300_000, 300_000]);
  });

  it('leaves out a last bit too short to time', () => {
    expect(buildSplits([point(0, 0), point(1030, 309_000)])).toHaveLength(1);
    expect(buildSplits([])).toEqual([]);
  });
});

it('formats without rounding a distance up', () => {
  expect(formatKm(4999)).toBe('4.99');
  expect(formatKm(5000)).toBe('5.00');
  expect(formatKm(0)).toBe('0.00');
  expect(formatDuration(65_999)).toBe('1:05');
  expect(formatDuration(3_725_000)).toBe('1:02:05');
  expect(formatPace(342.4)).toBe('5:42');
  expect(formatPace(359.7)).toBe('6:00');
  expect(formatPace(null)).toBe('–');
  expect(formatPace(4000)).toBe('–');
});
