export interface Sticker {
  /** Saved in settings, so never change one. */
  key: string;
  name: string;
  /** Null for no emoji. Drawn with the phone's own emoji font. */
  emoji: string | null;
  /** Faces left in every emoji font, so it is mirrored when the route goes right. */
  faces?: 'left';
}

export const STICKERS: readonly Sticker[] = [
  { key: 'runner', name: 'Runner', emoji: '🏃', faces: 'left' },
  { key: 'woman', name: 'Woman running', emoji: '🏃‍♀️', faces: 'left' },
  { key: 'man', name: 'Man running', emoji: '🏃‍♂️', faces: 'left' },
  { key: 'shoe', name: 'Running shoe', emoji: '👟' },
  { key: 'fire', name: 'Fire', emoji: '🔥' },
  { key: 'bolt', name: 'Lightning', emoji: '⚡' },
  { key: 'rocket', name: 'Rocket', emoji: '🚀' },
  { key: 'turtle', name: 'Turtle', emoji: '🐢' },
  { key: 'medal', name: 'Medal', emoji: '🏅' },
  { key: 'none', name: 'No emoji', emoji: null },
];

export const stickerOf = (key: string): Sticker =>
  STICKERS.find((sticker) => sticker.key === key) ?? STICKERS[0]!;
