import { pauseTrack, startTrack } from '@/logic/run';

import { runStatus, type StatusInput } from '../status';

const fine: StatusInput = {
  track: startTrack(0),
  now: 60_000,
  heardAt: 59_000,
  saveFailed: false,
  gpsFailed: false,
  locationOn: true,
  batterySaver: false,
  streets: true,
  online: true,
};

it('stays quiet when all is well', () => {
  expect(runStatus(fine)).toBeNull();
  expect(runStatus({ ...fine, streets: false, online: false })).toBeNull();
});

it('says the most urgent thing first', () => {
  const everything = { ...fine, saveFailed: true, locationOn: false, gpsFailed: true, batterySaver: true, online: false };
  expect(runStatus(everything)?.text).toMatch(/saving/);
  expect(runStatus({ ...everything, saveFailed: false })?.fix).toBe('location');
  expect(runStatus({ ...everything, saveFailed: false, locationOn: true })?.text).toMatch(/GPS/);
  expect(runStatus({ ...fine, batterySaver: true, online: false })?.text).toMatch(/Battery/);
  expect(runStatus({ ...fine, online: false })?.text).toMatch(/still records/);
});

it('notices when GPS goes quiet, but not right after a start or resume', () => {
  expect(runStatus({ ...fine, heardAt: 45_000 })?.text).toMatch(/Weak GPS/);
  expect(runStatus({ ...fine, heardAt: null, now: 5000 })).toBeNull();
  expect(runStatus({ ...fine, heardAt: 1000, track: { ...fine.track, segmentSince: 55_000 } })).toBeNull();
  expect(runStatus({ ...fine, heardAt: 1000, track: pauseTrack(fine.track, 2000) })).toBeNull();
});
