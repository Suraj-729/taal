import { drawAsImage, ImageFormat } from '@shopify/react-native-skia';
import type { File } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { CARD, CardArt, type CardProps } from '@/features/run/CardArt';

import { cardFile, saveFile } from './files';

const PNG = 'image/png';

async function makeCard(props: CardProps): Promise<File> {
  const image = await drawAsImage(<CardArt {...props} />, CARD);
  if (!image) throw new Error('The card could not be drawn');
  const file = cardFile();
  file.create({ overwrite: true });
  await file.write(image.encodeToBytes(ImageFormat.PNG, 100));
  return file;
}

/** Draws the card and opens the phone's share sheet. */
export async function shareCard(props: CardProps): Promise<void> {
  const file = await makeCard(props);
  await shareAsync(file.uri, { mimeType: PNG, dialogTitle: 'Share your run' });
}

/** Draws the card and puts it in the gallery. */
export async function saveCard(props: CardProps): Promise<string> {
  const file = await makeCard(props);
  const folder = await saveFile(file, `taal-run-${props.run.day}.png`, PNG);
  file.delete();
  return folder;
}
