import {
  drawAsImage,
  Fill,
  Group,
  ImageFormat,
  Path,
  RoundedRect,
  Text,
  type SkFont,
} from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import type { Run } from '@/db/types';
import { formatDay } from '@/logic/dates';
import { fitView } from '@/logic/geo';
import { routePath, thin } from '@/logic/route';
import { averagePace, formatDuration, formatKm, formatPace, type RunPoint } from '@/logic/run';
import { colors } from '@/theme';

const WIDTH = 1080;
const HEIGHT = 1350;
const EDGE = 84;
const ROUTE = { width: WIDTH, height: 720, padding: EDGE + 20 } as const;
/** The bars from the Taal mark, tallest first. */
const BEATS = [1, 0.46, 0.74, 0.58];

export interface CardFonts {
  /** 330 px, for the distance. */
  huge: SkFont;
  /** 60 px, for everything else. */
  line: SkFont;
}

interface Props {
  run: Run;
  points: readonly RunPoint[];
  fonts: CardFonts;
}

/** The route's shape on lime. There is no map and no place name, so it doesn't say where it was. */
export function CardArt({ run, points, fonts }: Props) {
  const view = fitView(points, ROUTE.width, ROUTE.height, ROUTE.padding, Infinity);
  const path = view ? routePath(thin(points, 900), view, ROUTE.width, ROUTE.height) : '';
  const km = formatKm(run.distanceM);
  const kmWidth = fonts.huge.measureText(km).width;
  const room = WIDTH - 2 * EDGE - 130;
  const shrink = Math.min(1, room / kmWidth);
  const facts = `${formatDuration(run.movingMs)}  at  ${formatPace(averagePace(run.distanceM, run.movingMs))} /km`;
  const date = formatDay(run.day, '');
  const dateWidth = fonts.line.measureText(date).width;
  const floor = HEIGHT - EDGE;

  return (
    <>
      <Fill color={colors.move} />
      {path !== '' && (
        <Path
          path={path}
          style="stroke"
          strokeWidth={26}
          strokeJoin="round"
          strokeCap="round"
          color={colors.ink}
        />
      )}
      <Group transform={[{ translateX: EDGE - 8 }, { translateY: 1030 }, { scale: shrink }]}>
        <Text x={0} y={0} text={km} font={fonts.huge} color={colors.ink} />
      </Group>
      <Text x={EDGE + kmWidth * shrink + 16} y={1030} text="km" font={fonts.line} color={colors.ink} />
      <Text x={EDGE} y={1130} text={facts} font={fonts.line} color={colors.ink} />
      {BEATS.map((tall, i) => (
        <RoundedRect
          key={tall}
          x={EDGE + i * 26}
          y={floor - 64 * tall}
          width={18}
          height={64 * tall}
          r={9}
          color={colors.ink}
        />
      ))}
      <Text x={EDGE + BEATS.length * 26 + 12} y={floor - 6} text="Taal" font={fonts.line} color={colors.ink} />
      <Text x={WIDTH - EDGE - dateWidth} y={floor - 6} text={date} font={fonts.line} color={colors.ink} />
    </>
  );
}

const cardFile = () => new File(Paths.cache, 'taal-run.png');

/** Draws the card and opens the phone's share sheet. */
export async function shareCard(props: Props): Promise<void> {
  const image = await drawAsImage(<CardArt {...props} />, { width: WIDTH, height: HEIGHT });
  if (!image) throw new Error('The card could not be drawn');
  const file = cardFile();
  file.create({ overwrite: true });
  file.write(image.encodeToBytes(ImageFormat.PNG, 100));
  await shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: 'Share your run' });
}

export async function deleteCard(): Promise<void> {
  const file = cardFile();
  if (file.exists) file.delete();
}
