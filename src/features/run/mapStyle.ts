import type { StyleSpecification } from '@maplibre/maplibre-react-native';

import { colors } from '@/theme';

/**
 * Taal's own street map, drawn on free OpenStreetMap data from OpenFreeMap. Ready-made dark maps
 * are too faint to read outdoors, so roads here are clearly lighter than the land. No metric
 * colour is used, which leaves lime to mean the route.
 */
const MAP = {
  green: '#17231B',
  water: '#1B2C38',
  building: '#1B1E24',
  smallRoad: '#3F444F',
  road: '#555B68',
  bigRoad: '#737988',
} as const;

export const MAP_CREDIT = 'Map © OpenStreetMap, OpenMapTiles, OpenFreeMap';

/** Nothing but the background. The route still draws on it, with no internet needed. */
export const PLAIN_MAP: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'ground', type: 'background', paint: { 'background-color': colors.base } }],
};

const source = 'streets';
const classIs = (...names: string[]) => ['in', ['get', 'class'], ['literal', names]] as const;
/** Road widths double with each zoom level near the ground, so streets keep their real size. */
const width = (far: number, near: number) =>
  ['interpolate', ['exponential', 1.6], ['zoom'], 12, far, 18, near] as const;
const name = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']] as const;
const label = {
  'text-color': colors.muted,
  'text-halo-color': colors.base,
  'text-halo-width': 1.5,
} as const;
const round = { 'line-cap': 'round', 'line-join': 'round' } as const;

export const STREET_MAP = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { [source]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    ...PLAIN_MAP.layers,
    {
      id: 'green',
      type: 'fill',
      source,
      'source-layer': 'landcover',
      filter: classIs('wood', 'grass'),
      paint: { 'fill-color': MAP.green },
    },
    {
      id: 'parks',
      type: 'fill',
      source,
      'source-layer': 'park',
      paint: { 'fill-color': MAP.green },
    },
    {
      id: 'water',
      type: 'fill',
      source,
      'source-layer': 'water',
      paint: { 'fill-color': MAP.water },
    },
    {
      id: 'rivers',
      type: 'line',
      source,
      'source-layer': 'waterway',
      paint: { 'line-color': MAP.water, 'line-width': width(1, 8) },
    },
    {
      id: 'buildings',
      type: 'fill',
      source,
      'source-layer': 'building',
      minzoom: 15,
      paint: { 'fill-color': MAP.building },
    },
    {
      id: 'paths',
      type: 'line',
      source,
      'source-layer': 'transportation',
      filter: classIs('path', 'track'),
      minzoom: 14,
      layout: round,
      paint: { 'line-color': MAP.smallRoad, 'line-width': width(0.6, 5) },
    },
    {
      id: 'small-roads',
      type: 'line',
      source,
      'source-layer': 'transportation',
      filter: classIs('minor', 'service'),
      minzoom: 12,
      layout: round,
      paint: { 'line-color': MAP.smallRoad, 'line-width': width(0.8, 16) },
    },
    {
      id: 'roads',
      type: 'line',
      source,
      'source-layer': 'transportation',
      filter: classIs('secondary', 'tertiary'),
      layout: round,
      paint: { 'line-color': MAP.road, 'line-width': width(1.6, 22) },
    },
    {
      id: 'big-roads',
      type: 'line',
      source,
      'source-layer': 'transportation',
      filter: classIs('motorway', 'trunk', 'primary'),
      layout: round,
      paint: { 'line-color': MAP.bigRoad, 'line-width': width(2.2, 26) },
    },
    {
      id: 'road-names',
      type: 'symbol',
      source,
      'source-layer': 'transportation_name',
      minzoom: 14,
      layout: {
        'symbol-placement': 'line',
        'text-field': name,
        'text-font': ['Noto Sans Regular'],
        'text-size': 12,
      },
      paint: label,
    },
    {
      id: 'places',
      type: 'symbol',
      source,
      'source-layer': 'place',
      filter: classIs('city', 'town', 'village', 'suburb', 'neighbourhood'),
      layout: {
        'text-field': name,
        'text-font': ['Noto Sans Bold'],
        'text-size': 14,
        'text-max-width': 8,
      },
      paint: { ...label, 'text-color': colors.text },
    },
  ],
} as unknown as StyleSpecification;
