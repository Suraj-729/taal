import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';

import { PLAIN_MAP, STREET_MAP } from '../mapStyle';

it.each([
  ['street map', STREET_MAP],
  ['plain map', PLAIN_MAP],
])('%s follows the MapLibre style rules', (_, style) => {
  expect(validateStyleMin(style)).toEqual([]);
});

it('only ever talks to OpenFreeMap, and the plain map talks to nobody', () => {
  const hosts = JSON.stringify(STREET_MAP).match(/https?:\/\/[^/"]+/g);
  expect(new Set(hosts)).toEqual(new Set(['https://tiles.openfreemap.org']));
  expect(JSON.stringify(PLAIN_MAP)).not.toContain('http');
});
