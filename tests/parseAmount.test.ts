import { describe, expect, it } from 'vitest';
import { parseAmount } from '../src/utils/parseAmount';

describe('parseAmount', () => {
  it.each([
    ['12', 12],
    ['  12 ', 12],
    ['12.34', 12.34],
    ['.5', 0.5],
    ['5.', 5],
    ['£250', 250],
    ['£1,234.50', 1234.5],
    ['1,234,567', 1234567],
    ['72.5%', 72.5],
    ['72.5 %', 72.5],
  ])('reads "%s" as %s', (text, amount) => {
    expect(parseAmount(text)).toBe(amount);
  });

  it.each([
    '',
    ' ',
    '.',
    '£',
    '%',
    '-5',
    '£-5',
    'abc',
    '5 apples',
    '1.2.3',
    '1 000',
    '12,34',
    '1234,567',
    '0,123',
    '1,234,56',
    '1.234,5',
    '£5%',
    '%5',
    '5£',
    '1e3',
    '0x10',
    'Infinity',
    '9'.repeat(400),
  ])('rejects "%s"', (text) => {
    expect(parseAmount(text, { allowZero: true })).toBeNull();
  });

  it('accepts zero only when allowed', () => {
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('0.00')).toBeNull();
    expect(parseAmount('0', { allowZero: true })).toBe(0);
  });
});
