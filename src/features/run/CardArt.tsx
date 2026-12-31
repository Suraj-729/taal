import {
  Fill,
  Group,
  Paragraph,
  Path,
  RoundedRect,
  Skia,
  Text,
  type SkFont,
} from '@shopify/react-native-skia';
import type { ReactNode } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import type { Run } from '@/db/types';
import { formatDay } from '@/logic/dates';
import { fitView } from '@/logic/geo';
import { routePath, strides, thin, type Stride } from '@/logic/route';
import { averagePace, formatDuration, formatKm, formatPace, type RunPoint } from '@/logic/run';
import { colors } from '@/theme';

import type { Sticker } from './stickers';

export const CARD = { width: 1080, height: 1350 } as const;
const EDGE = 84;
const ROUTE = { width: CARD.width, height: 720, padding: EDGE + 20 } as const;
const MOST_POINTS = 900;
const STRIDES = 240;
const STICKER_SIZE = 150;
/** Around everything when there is no background, so it reads on a bright photo and a dark one. */
const OUTLINE = 16;
/** Small letters would fill up with the same outline as the big number. */
const THIN_OUTLINE = 11;
/** The bars from the Taal mark, tallest first. */
const BEATS = [1, 0.46, 0.74, 0.58];

export interface CardFonts {
  /** 330 px, for the distance. */
  huge: SkFont;
  /** 60 px, for everything else. */
  line: SkFont;
}

export interface CardProps {
  run: Run;
  points: readonly RunPoint[];
  fonts: CardFonts;
  background: boolean;
  sticker: Sticker;
}

interface TextProps {
  x: number;
  y: number;
  text: string;
  font: SkFont;
  color: string;
  outline: boolean;
}

function Words({ outline, color, ...where }: TextProps) {
  return (
    <>
      {outline && (
        <Text
          {...where}
          color={colors.ink}
          style="stroke"
          strokeWidth={where.font.getSize() > 100 ? OUTLINE : THIN_OUTLINE}
          strokeJoin="round"
        />
      )}
      <Text {...where} color={color} />
    </>
  );
}

/** Where the emoji stands once so much of the line is drawn. */
function standAt(steps: readonly Stride[], share: number, mirrored: boolean) {
  'worklet';
  const { x, y, facing } = steps[Math.round(share * (steps.length - 1))]!;
  return [{ translateX: x }, { translateY: y }, { scaleX: mirrored && facing === 1 ? -1 : 1 }];
}

/** Drawn as a paragraph, because only that finds the phone's own emoji. Centred on zero. */
function Emoji({ emoji }: { emoji: string }) {
  const paragraph = Skia.ParagraphBuilder.Make()
    .pushStyle({ fontSize: STICKER_SIZE })
    .addText(emoji)
    .pop()
    .build();
  const room = STICKER_SIZE * 3;
  paragraph.layout(room);
  const [x, y] = [-paragraph.getLongestLine() / 2, -paragraph.getHeight() / 2];
  return <Paragraph paragraph={paragraph} x={x} y={y} width={room} />;
}

interface MovingProps {
  steps: readonly Stride[];
  mirrored: boolean;
  drawn: SharedValue<number>;
  children: ReactNode;
}

function Moving({ steps, mirrored, drawn, children }: MovingProps) {
  const transform = useDerivedValue(() => standAt(steps, drawn.get(), mirrored));
  return <Group transform={transform}>{children}</Group>;
}

/**
 * The route's shape with its numbers. There is no map and no place name, so it doesn't say where it
 * was. `drawn` goes from 0 to 1 while the route draws itself on screen; the shared picture is whole.
 */
export function CardArt({ run, points, fonts, background, sticker, drawn }: CardProps & { drawn?: SharedValue<number> }) {
  const outline = !background;
  const mirrored = sticker.faces === 'left';
  const words = background ? colors.ink : colors.text;
  const view = fitView(points, ROUTE.width, ROUTE.height, ROUTE.padding, Infinity);
  const kept = thin(points, MOST_POINTS);
  const path = view ? routePath(kept, view, ROUTE.width, ROUTE.height) : '';
  const steps = view ? strides(kept, view, ROUTE.width, ROUTE.height, STRIDES) : [];

  const km = formatKm(run.distanceM);
  const kmWidth = fonts.huge.measureText(km).width;
  const room = CARD.width - 2 * EDGE - 130;
  const shrink = Math.min(1, room / kmWidth);
  const facts = `${formatDuration(run.movingMs)}  at  ${formatPace(averagePace(run.distanceM, run.movingMs))} /km`;
  const date = formatDay(run.day, '');
  const dateWidth = fonts.line.measureText(date).width;
  const floor = CARD.height - EDGE;
  const line = { style: 'stroke', strokeJoin: 'round', strokeCap: 'round', ...(drawn && { end: drawn }) } as const;

  return (
    <>
      {background && <Fill color={colors.move} />}
      {path !== '' && (
        <>
          {outline && <Path path={path} {...line} strokeWidth={26 + OUTLINE} color={colors.ink} />}
          <Path path={path} {...line} strokeWidth={26} color={background ? colors.ink : colors.move} />
        </>
      )}
      {steps.length > 0 &&
        sticker.emoji !== null &&
        (drawn ? (
          <Moving steps={steps} mirrored={mirrored} drawn={drawn}>
            <Emoji emoji={sticker.emoji} />
          </Moving>
        ) : (
          <Group transform={standAt(steps, 1, mirrored)}>
            <Emoji emoji={sticker.emoji} />
          </Group>
        ))}
      <Group transform={[{ translateX: EDGE - 8 }, { translateY: 1030 }, { scale: shrink }]}>
        <Words x={0} y={0} text={km} font={fonts.huge} color={words} outline={outline} />
      </Group>
      <Words x={EDGE + kmWidth * shrink + 16} y={1030} text="km" font={fonts.line} color={words} outline={outline} />
      <Words x={EDGE} y={1130} text={facts} font={fonts.line} color={words} outline={outline} />
      {BEATS.map((tall, i) => {
        const bar = { x: EDGE + i * 26, y: floor - 64 * tall, width: 18, height: 64 * tall, r: 9 };
        return (
          <Group key={tall}>
            {outline && (
              <RoundedRect {...bar} style="stroke" strokeWidth={THIN_OUTLINE} color={colors.ink} />
            )}
            <RoundedRect {...bar} color={words} />
          </Group>
        );
      })}
      <Words x={EDGE + BEATS.length * 26 + 12} y={floor - 6} text="Taal" font={fonts.line} color={words} outline={outline} />
      <Words x={CARD.width - EDGE - dateWidth} y={floor - 6} text={date} font={fonts.line} color={words} outline={outline} />
    </>
  );
}
