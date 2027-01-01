import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Diary } from '@/logic/cycle';

import { Calendar } from '../Calendar';
import { DayPanel } from '../DayPanel';
import { PastCycles } from '../PastCycles';
import { dayRange, nextWords } from '../words';

const today = '2027-01-12';
const diary: Diary = {
  '2027-01-02': { flow: 'heavy', symptoms: ['cramps', 'tired'] },
  '2027-01-03': { flow: 'spotting' },
};

it('says every day out loud, and keeps days to come out of reach', async () => {
  const onDay = jest.fn();
  await render(
    <Calendar month="2027-01" diary={diary} today={today} selected={today} likely={{ from: '2027-01-20', to: '2027-01-22' }} onMonth={jest.fn()} onDay={onDay} />,
  );
  await fireEvent.press(screen.getByLabelText('2 Jan, heavy bleeding, 2 symptoms'));
  expect(onDay).toHaveBeenCalledWith('2027-01-02');
  screen.getByLabelText('3 Jan, spotting');
  await fireEvent.press(screen.getByLabelText('21 Jan, next period may start'));
  expect(onDay).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Next month')).toBeDisabled();
});

it('changes one thing about a day and leaves the rest', async () => {
  const onChange = jest.fn();
  await render(<DayPanel title="Today" entry={{ flow: 'light', symptoms: ['tired'] }} onChange={onChange} />);
  await fireEvent.press(screen.getByLabelText('Heavy'));
  expect(onChange).toHaveBeenLastCalledWith({ flow: 'heavy', symptoms: ['tired'] });
  await fireEvent.press(screen.getByLabelText('Tired'));
  expect(onChange).toHaveBeenLastCalledWith({ flow: 'light', symptoms: [] });
  await fireEvent.press(screen.getByLabelText('None'));
  expect(onChange).toHaveBeenLastCalledWith({ flow: undefined, symptoms: ['tired'] });
});

it('can leave out a cycle that was not written down whole', async () => {
  const onLeaveOut = jest.fn();
  const cycle = { start: '2026-11-01', length: 62, periodDays: 5, leftOut: false };
  await render(<PastCycles cycles={[cycle]} today={today} onLeaveOut={onLeaveOut} />);
  await fireEvent.press(screen.getByLabelText('Leave out the cycle from 1 Nov 2026'));
  expect(onLeaveOut).toHaveBeenCalledWith('2026-11-01', true);
});

it('puts dates in plain words', () => {
  expect(dayRange('2027-01-20', '2027-01-29', today)).toBe('20 to 29 Jan');
  expect(dayRange('2027-01-28', '2027-02-09', today)).toBe('28 Jan to 9 Feb');
  expect(dayRange(today, '2027-01-15', today)).toBe('today to 15 Jan');
  expect(nextWords({ kind: 'learning', left: 1 }, today)).toBe('1 more finished cycle and Taal can give you dates');
});
