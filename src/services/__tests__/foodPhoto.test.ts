import { askAboutPhoto } from '../foodPhoto';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-image-picker', () => ({}));

const photo = { uri: 'file:///somewhere/IMG_2026.jpg', width: 3, height: 4, base64: 'AAAA' };
const key = { key: 'sk-or-v1-secret', model: 'maker/model' };
const mockFetch = jest.fn();
const ask = (signal = new AbortController().signal) => askAboutPhoto(photo, 'What is this?', key, signal);
/** Like the real one: waits until it is stopped. */
const hang = (_: string, { signal }: RequestInit) =>
  new Promise((_resolve, reject) => signal!.addEventListener('abort', () => reject(new Error('Aborted'))));

beforeEach(() => {
  mockFetch.mockReset();
  global.fetch = mockFetch;
});

it('sends the picture and the question, and nothing else', async () => {
  mockFetch.mockResolvedValue({ status: 200, json: async () => ({ choices: [{ message: { content: 'hi' } }] }) });
  await expect(ask()).resolves.toBe('hi');
  const [url, { headers, body }] = mockFetch.mock.calls[0];
  expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
  expect(headers).toEqual({ Authorization: 'Bearer sk-or-v1-secret', 'Content-Type': 'application/json' });
  expect(Object.keys(JSON.parse(body)).sort()).toEqual(['max_tokens', 'messages', 'model', 'reasoning', 'temperature']);
  expect(body).not.toMatch(/IMG_2026|secret/);
});

it('tells no internet, a page instead of an answer and a slow model apart', async () => {
  mockFetch.mockRejectedValueOnce(new TypeError('Network request failed'));
  await expect(ask()).rejects.toMatchObject({ problem: 'offline' });
  mockFetch.mockResolvedValueOnce({ status: 502, json: async () => JSON.parse('<html>') });
  await expect(ask()).rejects.toMatchObject({ problem: 'busy' });

  jest.useFakeTimers();
  mockFetch.mockImplementationOnce(hang);
  const slow = expect(ask()).rejects.toMatchObject({ problem: 'busy' });
  jest.advanceTimersByTime(90_000);
  await slow;
  jest.useRealTimers();
});

it('stops when the screen is left', async () => {
  const control = new AbortController();
  mockFetch.mockImplementationOnce(hang);
  const asked = expect(ask(control.signal)).rejects.toThrow();
  control.abort();
  await asked;
});

it('asks once more, with thinking, when a model can’t do without', async () => {
  const error = { code: 400, message: 'Reasoning is mandatory for this endpoint and cannot be disabled.' };
  mockFetch
    .mockResolvedValueOnce({ status: 400, json: async () => ({ error }) })
    .mockResolvedValueOnce({ status: 200, json: async () => ({ choices: [{ message: { content: 'hi' } }] }) });
  await expect(ask()).resolves.toBe('hi');
  expect(mockFetch.mock.calls.map(([, { body }]) => 'reasoning' in JSON.parse(body))).toEqual([true, false]);
  mockFetch.mockResolvedValue({ status: 400, json: async () => ({ error }) });
  await expect(ask()).rejects.toMatchObject({ problem: 'model' });
  expect(mockFetch).toHaveBeenCalledTimes(4); // never in circles
});
