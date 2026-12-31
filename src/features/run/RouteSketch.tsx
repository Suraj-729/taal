import { Canvas, Group, Path } from '@shopify/react-native-skia';

import { SKETCH_SIZE } from '@/logic/route';
import { colors } from '@/theme';

/** The shape of a run, small enough for a list. */
export function RouteSketch({ path, size }: { path: string; size: number }) {
  if (path === '') return null;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Group transform={[{ scale: size / SKETCH_SIZE }]}>
        <Path
          path={path}
          style="stroke"
          strokeWidth={(5 * SKETCH_SIZE) / size}
          strokeJoin="round"
          strokeCap="round"
          color={colors.move}
        />
      </Group>
    </Canvas>
  );
}
