import { FOODS } from '@/data/foods';

import { portionGrams, portionNutrients, portionText, type Food } from '../food';
import {
  looksLikeKey,
  looksLikeModel,
  PHOTO_MODEL,
  PhotoError,
  photoQuestion,
  photoRequest,
  portionFor,
  readAnswer,
  readReply,
} from '../photoFood';

const paneer = { kcal: 140, protein: 7, carbs: 5, fat: 10.5, fibre: 2 };
const answer = (foods: unknown, around = (json: string) => json) =>
  readAnswer(around(JSON.stringify({ foods })), FOODS, []);
const shown = (foods: unknown) =>
  answer(foods)?.guesses.map(({ food, portion }) => `${food.name}: ${portionText(portion)}`);

describe('reading the answer', () => {
  it('uses Taal’s own numbers for foods it knows, whatever the AI says about them', () => {
    const result = answer([{ key: 'roti', name: 'Chapati', grams: 82, per100: { ...paneer, kcal: 900 } }]);
    const [guess] = result!.guesses;
    expect(guess!.food).toBe(FOODS.find(({ key }) => key === 'roti'));
    expect(portionText(guess!.portion)).toBe('2 roti, 80 g');
  });

  it('marks a dish that is not in the list as a guess', () => {
    const [guess] = answer([{ key: null, name: 'litti  chokha', grams: 148, per100: paneer }])!.guesses;
    expect(guess!.food).toMatchObject({ key: 'ai:litti-chokha', name: 'Litti chokha', source: { from: 'ai' } });
    expect(portionGrams(guess!.portion)).toBe(150);
    expect(portionNutrients(guess!.food.per100, guess!.portion).protein).toBeCloseTo(10.5);
  });

  it('finds a known food by name when its key is wrong or missing, your own foods too', () => {
    const own: Food = { ...FOODS[0]!, key: 'my:1', name: 'Protein bar', servings: [{ name: 'serving', g: 60 }] };
    const text = JSON.stringify({ foods: [{ key: 'nope', name: 'roti', grams: 40 }, { name: 'protein bar', grams: 60 }] });
    expect(readAnswer(text, FOODS, [own])!.guesses.map(({ food }) => food.key)).toEqual(['roti', 'my:1']);
  });

  it('adds up the same food named twice', () => {
    expect(shown([{ key: 'roti', grams: 40 }, { key: 'roti', grams: 80 }])).toEqual(['Roti: 3 roti, 120 g']);
  });

  it.each([
    ['plain', (json: string) => json],
    ['fenced', (json: string) => `\`\`\`json\n${json}\n\`\`\``],
    ['with talk around it', (json: string) => `I see {a plate} with "food".\n${json}\nHope that helps {really}!`],
    ['wrapped', (json: string) => `{"result": ${json}}`],
  ])('reads it %s', (_, around) => {
    expect(answer([{ key: 'roti', name: 'a } brace "', grams: 80 }], around)?.guesses).toHaveLength(1);
  });

  it.each(['', 'Sorry, I can’t see that.', '{"foods": "none"}', '{"foods":[{"key":"roti","grams":80}', '[]', 'null'])(
    'says so when there is no answer in it: %s',
    (text) => expect(readAnswer(text, FOODS, [])).toBeNull(),
  );

  it('knows an empty plate from no answer', () => {
    expect(answer([])).toEqual({ guesses: [], unsure: [] });
  });

  it('leaves out numbers that can’t be right, and says which food they were for', () => {
    const odd = [
      { name: 'Too heavy', grams: 100, per100: { ...paneer, carbs: 95 } },
      { name: 'Too strong', grams: 100, per100: { kcal: 2000, protein: 0, carbs: 0, fat: 100, fibre: 0 } },
      { name: 'Light as air', grams: 100, per100: { kcal: 10, protein: 20, carbs: 20, fat: 10, fibre: 0 } },
      { name: 'From nowhere', grams: 100, per100: { kcal: 600, protein: 1, carbs: 2, fat: 1, fibre: 0 } },
      { name: 'Negative', grams: 100, per100: { ...paneer, fat: -4 } },
      { name: 'No numbers', grams: 100 },
      { key: 'roti', name: 'Roti', grams: 9000 },
      { key: 'dal', name: 'Dal', grams: 'plenty' },
    ];
    expect(answer(odd)).toEqual({
      guesses: [],
      unsure: ['Too heavy', 'Too strong', 'Light as air', 'From nowhere', 'Negative', 'No numbers', 'Roti', 'Dal, home style'],
    });
    expect(answer(['roti', 7, null, { grams: 10 }])).toEqual({ guesses: [], unsure: [] });
  });

  it('accepts wine, and a missing fibre', () => {
    const wine = { name: 'Red wine', grams: 150, per100: { kcal: 85, protein: 0.1, carbs: 2.6, fat: 0 } };
    expect(answer([wine])!.guesses[0]!.food.per100.fibre).toBeNull();
  });

  it('cleans names and never takes more than a plate holds', () => {
    const [guess] = answer([{ name: `  evil\n\u0007 ${'x'.repeat(200)}`, grams: '120', per100: paneer }])!.guesses;
    expect(guess!.food.name).toMatch(/^Evil x+$/);
    expect(guess!.food.name.length).toBeLessThanOrEqual(40);
    const many = Array.from({ length: 50 }, (_, i) => ({ name: `Dish ${i}`, grams: 50, per100: paneer }));
    expect(answer(many)!.guesses).toHaveLength(12);
  });
});

it('counts in servings when that is close to the weight, and weighs when it is not', () => {
  const egg = FOODS.find(({ key }) => key === 'egg')!;
  expect(portionText(portionFor(egg, 100))).toBe('2 eggs, 100 g');
  const roti = FOODS.find(({ key }) => key === 'roti')!;
  expect(portionText(portionFor(roti, 12))).toBe('12 g');
  for (const food of FOODS) {
    for (const grams of [5, 30, 75, 150, 400, 1999]) {
      const off = Math.abs(portionGrams(portionFor(food, grams)) - grams);
      expect(off).toBeLessThanOrEqual(Math.max(5, grams * 0.2));
    }
  }
});

describe('what is sent', () => {
  it('is a fixed question about the whole food list, and the picture', () => {
    const question = photoQuestion(FOODS);
    for (const { key } of FOODS) expect(question).toContain(`\n${key}: `);
    // Its own example is an answer Taal can read, with one food from the list and one that isn't.
    const example = readAnswer(question, FOODS, [])!;
    expect(example.guesses.map(({ food }) => food.key)).toEqual(['roti', 'ai:litti-chokha']);
    expect(photoRequest('maker/model', question, 'AAAA')).toEqual({
      model: 'maker/model',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: question },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } },
          ],
        },
      ],
      reasoning: { enabled: false },
      temperature: 0.2,
      max_tokens: 2000,
    });
  });

  it('has a spare only for the free model Taal picked itself', () => {
    expect(photoRequest(PHOTO_MODEL, '', '')).toMatchObject({ models: [PHOTO_MODEL, expect.stringMatching(/:free$/)] });
    expect(photoRequest('maker/model', '', '')).not.toHaveProperty('models');
  });
});

describe('reading the reply', () => {
  const problem = (status: number, body: unknown) => {
    try {
      readReply(status, body);
    } catch (error) {
      return error instanceof PhotoError ? error.problem : error;
    }
    return null;
  };
  const words = (content: unknown) => ({ choices: [{ message: { content } }] });

  it('gives back the words', () => {
    expect(readReply(200, words('hi'))).toBe('hi');
    expect(readReply(200, words([{ type: 'text', text: 'h' }, { type: 'text', text: 'i' }]))).toBe('hi');
  });

  it.each([
    [401, null, 'key'],
    [402, null, 'credits'],
    [429, { error: { code: 429, message: 'Rate limit exceeded: free-models-per-day' } }, 'limit'],
    [404, { error: { code: 404, message: 'No endpoints found matching your data policy' } }, 'privacy'],
    [404, { error: { code: 404, message: 'No endpoints found that support image input' } }, 'model'],
    [400, { error: { code: 400, message: 'x is not a valid model ID' } }, 'model'],
    [502, '<html>', 'busy'],
    [200, { error: { code: 503, message: 'down' } }, 'busy'],
    [200, { choices: [{ finish_reason: 'error', error: { code: 429, message: 'full' } }] }, 'limit'],
    [200, words(''), 'unclear'],
    [200, null, 'unclear'],
  ])('%s %j is %s', (status, body, expected) => expect(problem(status, body)).toBe(expected));
});

it('spots a wrong paste', () => {
  expect(looksLikeKey(`sk-or-v1-${'a1'.repeat(32)}`)).toBe(true);
  for (const wrong of ['', 'sk-or-', 'sk-proj-abcdefghijklmnopqrstuvwxyz', `sk-or-v1-${'a'.repeat(30)} x`]) {
    expect(looksLikeKey(wrong)).toBe(false);
  }
  expect(looksLikeModel(PHOTO_MODEL)).toBe(true);
  for (const wrong of ['', 'nemotron', 'https://openrouter.ai/nvidia/x', 'a/b c']) expect(looksLikeModel(wrong)).toBe(false);
});
