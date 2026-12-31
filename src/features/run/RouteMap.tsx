import { Camera, Map } from '@maplibre/maplibre-react-native';
import { Canvas, Circle, Path } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Txt } from '@/components/Txt';
import { fitView, projector } from '@/logic/geo';
import { routePath, thin } from '@/logic/route';
import type { RunPoint } from '@/logic/run';
import { colors, radius, space } from '@/theme';

import { MAP_CREDIT, STREET_MAP } from './mapStyle';

const PADDING = 44;
const MOST_POINTS = 1200;
const DRAW_MS = 1500;

interface Props {
  points: readonly RunPoint[];
  width: number;
  height: number;
  streets: boolean;
  label: string;
}

/**
 * The finished route, drawing itself once. The line sits on its own layer above the map and is
 * placed with the same maths the map uses, so it looks the same with or without internet.
 */
export function RouteMap({ points, width, height, streets, label }: Props) {
  const still = useReducedMotion();
  const drawn = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    drawn.set(
      withDelay(350, withTiming(1, { duration: DRAW_MS, easing: Easing.inOut(Easing.cubic) })),
    );
  }, [drawn, still]);
  const arrived = useDerivedValue(() => Math.max(0, (drawn.get() - 0.9) * 10) * 9);
  const arrivedEdge = useDerivedValue(() => arrived.get() * 1.55);

  const view = fitView(points, width, height, PADDING);
  const first = points[0];
  const last = points.at(-1);
  if (!view || !first || !last) return null;

  const path = routePath(thin(points, MOST_POINTS), view, width, height);
  const place = projector(view, width, height);
  const start = place(first);
  const end = place(last);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.frame, { width, height }]}>
      {streets && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Map
            style={StyleSheet.absoluteFill}
            mapStyle={STREET_MAP}
            androidView="texture"
            dragPan={false}
            touchZoom={false}
            touchRotate={false}
            touchPitch={false}
            logo={false}
            attribution={false}
            compass={false}>
            <Camera
              initialViewState={{ center: [view.center.lng, view.center.lat], zoom: view.zoom }}
            />
          </Map>
        </View>
      )}
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {path !== '' && (
          <>
            <Path
              path={path}
              end={drawn}
              style="stroke"
              strokeWidth={13}
              strokeJoin="round"
              strokeCap="round"
              color={colors.ink}
            />
            <Path
              path={path}
              end={drawn}
              style="stroke"
              strokeWidth={7}
              strokeJoin="round"
              strokeCap="round"
              color={colors.move}
            />
          </>
        )}
        <Circle cx={start.x} cy={start.y} r={10} color={colors.ink} />
        <Circle cx={start.x} cy={start.y} r={6} color={colors.move} />
        <Circle cx={end.x} cy={end.y} r={arrivedEdge} color={colors.ink} />
        <Circle cx={end.x} cy={end.y} r={arrived} color={colors.text} />
      </Canvas>
      {streets && (
        <Txt variant="small" color="muted" maxFontSizeMultiplier={1.2} style={styles.credit}>
          {MAP_CREDIT}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surface },
  credit: {
    position: 'absolute',
    left: space.m,
    right: space.m,
    bottom: space.s,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
});
