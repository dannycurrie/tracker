import { describe, expect, it } from 'vitest';
import { formatValue } from '../src/utils/formatValue';
import { metric } from './helpers';

describe('formatValue', () => {
  it.each([
    ['cumulative', 1234, '1234'],
    ['cumulative', null, '0'],
    ['timed', 1234, '1234 min'],
    ['timed', null, '0'],
    ['average', 4, '4.0'],
    ['average', null, '—'],
    ['pomodoro', 1, '1 pomodoro'],
    ['pomodoro', null, '0 pomodoros'],
  ] as const)('leaves a weekly or monthly %s of %s without a unit as %s', (type, value, text) => {
    expect(formatValue(metric({ type, timeframe: 'weekly' }), value)).toBe(text);
    expect(formatValue(metric({ type, timeframe: 'monthly', unit: null }), value)).toBe(text);
  });

  it.each([
    [0, '0'],
    [999, '999'],
    [1000, '1,000'],
    [1234567.5, '1,234,567.5'],
    [0.1 + 0.2, '0.3'],
    [12.345678, '12.35'],
    [999.999, '1,000'],
    [null, '0'],
  ])('formats a yearly count of %s as %s', (value, text) => {
    expect(formatValue(metric({ type: 'cumulative', timeframe: 'yearly' }), value)).toBe(text);
  });

  it.each([
    ['£', 1234, '£1,234'],
    ['£', 1234.5, '£1,234.50'],
    ['£', null, '£0'],
    ['%', 72.5, '72.5%'],
    ['widgets', 1200, '1,200 widgets'],
  ])('places the unit %s', (unit, value, text) => {
    expect(formatValue(metric({ type: 'cumulative', timeframe: 'weekly', unit }), value)).toBe(
      text
    );
  });

  it('formats latest numbers, with a dash when there is none', () => {
    const latest = metric({ type: 'latest', timeframe: 'monthly' });
    expect(formatValue(latest, 1234.25)).toBe('1,234.25');
    expect(formatValue(latest, 0)).toBe('0');
    expect(formatValue(latest, null)).toBe('—');
    expect(formatValue({ ...latest, unit: '%' }, null)).toBe('—');
  });

  it('ignores units on timed and pomodoro metrics', () => {
    expect(formatValue(metric({ type: 'timed', unit: '£' }), 30)).toBe('30 min');
    expect(formatValue(metric({ type: 'pomodoro', unit: '£' }), 2)).toBe('2 pomodoros');
  });
});
