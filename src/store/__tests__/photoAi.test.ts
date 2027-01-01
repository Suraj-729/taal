import { PHOTO_MODEL } from '@/logic/photoFood';

import { usePhotoAi } from '../photoAi';

const mockSafe = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => mockSafe.get(name) ?? null,
  setItemAsync: async (name: string, value: string) => void mockSafe.set(name, value),
  deleteItemAsync: async (name: string) => void mockSafe.delete(name),
}));
const mockFetch = jest.fn();
const KEY = 'sk-or-v1-secret';

beforeEach(async () => {
  mockSafe.clear();
  mockFetch.mockReset().mockResolvedValue({ status: 200 });
  global.fetch = mockFetch;
  await usePhotoAi.getState().load();
});

it('is off until a key is saved, and off again when it is removed', async () => {
  expect(usePhotoAi.getState().status).toBe('off');
  await usePhotoAi.getState().save(KEY, PHOTO_MODEL);
  expect(usePhotoAi.getState()).toMatchObject({ status: 'on', model: PHOTO_MODEL });
  expect(JSON.stringify(usePhotoAi.getState())).not.toContain(KEY); // it stays in the key store
  await usePhotoAi.getState().save(null, 'maker/other');
  expect(mockFetch).toHaveBeenCalledTimes(1); // a new model needs no new check
  expect(JSON.parse([...mockSafe.values()][0]!)).toEqual({ key: KEY, model: 'maker/other' });
  await usePhotoAi.getState().remove();
  expect(usePhotoAi.getState().status).toBe('off');
  expect(mockSafe.size).toBe(0);
});

it('keeps nothing when OpenRouter doesn’t know the key or can’t be asked', async () => {
  mockFetch.mockResolvedValueOnce({ status: 401 });
  await expect(usePhotoAi.getState().save(KEY, PHOTO_MODEL)).rejects.toMatchObject({ problem: 'key' });
  mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'));
  await expect(usePhotoAi.getState().save(KEY, PHOTO_MODEL)).rejects.toMatchObject({ problem: 'offline' });
  expect(mockSafe.size).toBe(0);
  expect(usePhotoAi.getState().status).toBe('off');
});
