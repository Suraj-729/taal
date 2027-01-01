import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * What expo-crypto does on a phone, done by Node here: AES-256-GCM with a fresh 12-byte nonce, and
 * nonce, ciphertext and tag in one piece.
 */
type Data = string | Uint8Array;
const bytesOf = (data: Data) => (typeof data === 'string' ? Buffer.from(data, 'base64') : Buffer.from(data));

export class AESEncryptionKey {
  constructor(readonly raw: Buffer) {}
  static generate = async () => new AESEncryptionKey(randomBytes(32));
  static import = async (text: string) => new AESEncryptionKey(Buffer.from(text, 'base64'));
  encoded = async () => this.raw.toString('base64');
}

export class AESSealedData {
  constructor(readonly all: Buffer) {}
  static fromCombined = (data: Data) => new AESSealedData(bytesOf(data));
  combined = async () => this.all.toString('base64');
}

interface Options {
  additionalData: Uint8Array;
}

export async function aesEncryptAsync(data: Data, key: AESEncryptionKey, { additionalData }: Options) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key.raw, nonce).setAAD(additionalData);
  const body = Buffer.concat([cipher.update(bytesOf(data)), cipher.final()]);
  return new AESSealedData(Buffer.concat([nonce, body, cipher.getAuthTag()]));
}

export async function aesDecryptAsync({ all }: AESSealedData, key: AESEncryptionKey, { additionalData }: Options) {
  const open = createDecipheriv('aes-256-gcm', key.raw, all.subarray(0, 12)).setAAD(additionalData);
  open.setAuthTag(all.subarray(-16));
  return new Uint8Array(Buffer.concat([open.update(all.subarray(12, -16)), open.final()]));
}
