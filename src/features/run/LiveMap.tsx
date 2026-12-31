import { Camera, GeoJSONSource, Layer, Map } from '@maplibre/maplibre-react-native';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { thin, toSegments } from '@/logic/route';
import type { Fix, RunPoint } from '@/logic/run';
import { colors } from '@/theme';

import { PLAIN_MAP, STREET_MAP } from './mapStyle';

/** Plenty for a smooth line on a phone, even hours into a run. */
const MOST_POINTS = 1500;
const ZOOM = 16;

interface Props {
  points: readonly RunPoint[];
  here: Fix;
  streets: boolean;
}

/** Follows the runner. It can't be dragged, so it never needs to be found again mid-run. */
export function LiveMap({ points, here, streets }: Props) {
  const still = useReducedMotion();
  const center: [number, number] = [here.lng, here.lat];
  const line: GeoJSON.Feature = {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'MultiLineString',
      coordinates: toSegments(thin(points, MOST_POINTS))
        .filter((segment) => segment.length > 1)
        .map((segment) => segment.map(({ lng, lat }) => [lng, lat])),
    },
  };
  const spot: GeoJSON.Feature = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Point', coordinates: center },
  };

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={streets ? STREET_MAP : PLAIN_MAP}
        dragPan={false}
        touchZoom={false}
        touchRotate={false}
        touchPitch={false}
        logo={false}
        attribution={false}
        compass={false}>
        <Camera
          initialViewState={{ center, zoom: ZOOM }}
          center={center}
          zoom={ZOOM}
          duration={still ? 0 : 900}
          easing="linear"
        />
        <GeoJSONSource id="route" data={line}>
          <Layer
            id="route-edge"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': colors.ink, 'line-width': 12 }}
          />
          <Layer
            id="route-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': colors.move, 'line-width': 7 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="here" data={spot}>
          <Layer
            id="here-dot"
            type="circle"
            paint={{
              'circle-radius': 9,
              'circle-color': colors.text,
              'circle-stroke-width': 5,
              'circle-stroke-color': colors.ink,
            }}
          />
        </GeoJSONSource>
      </Map>
    </View>
  );
}
