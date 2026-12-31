import { render, screen, userEvent } from '@testing-library/react-native';

import { EMPTY_DRAFT, type Draft } from '../draft';
import { Question } from '../Question';

async function showGoal(patch: Partial<Draft>) {
  const onChange = jest.fn();
  await render(<Question field="goal" draft={{ ...EMPTY_DRAFT, ...patch }} onChange={onChange} />);
  return onChange;
}

describe('goal question', () => {
  it('lets a healthy adult pick weight loss', async () => {
    const onChange = await showGoal({ age: 30, kg: 75 });
    await userEvent.press(screen.getByRole('radio', { name: /lose weight/i }));
    expect(onChange).toHaveBeenCalledWith({ goal: 'lose' });
  });

  it.each([
    ['under 18', { age: 17, kg: 75 }, /not offered under 18/i],
    ['BMI under 18.5', { age: 30, kg: 48 }, /under 18\.5/i],
  ])('blocks weight loss for %s and says why', async (_, patch, reason) => {
    const onChange = await showGoal(patch);
    const option = screen.getByRole('radio', { name: /lose weight/i });
    expect(option).toBeDisabled();
    expect(screen.getByText(reason)).toBeOnTheScreen();
    await userEvent.press(option);
    expect(onChange).not.toHaveBeenCalled();
  });
});
