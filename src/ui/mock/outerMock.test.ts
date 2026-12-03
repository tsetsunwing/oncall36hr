import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, MOCK_SAVE_SLOTS, ROUND_CASES, SETUP_FIELD_META } from './outerMock';

describe('outerMock', () => {
  it('includes ONCALL shift in setup options', () => {
    const shift = SETUP_FIELD_META.find((f) => f.key === 'shift');
    expect(shift?.options.some((o) => o.value === 'ONCALL')).toBe(true);
  });

  it('defaults setup to ONCALL', () => {
    expect(DEFAULT_SETUP.shift).toBe('ONCALL');
  });

  it('provides multiple round cases with MCQ', () => {
    expect(ROUND_CASES.length).toBeGreaterThanOrEqual(2);
    expect(ROUND_CASES[0]?.choices).toHaveLength(4);
  });

  it('includes save slots for library preview', () => {
    expect(MOCK_SAVE_SLOTS.length).toBeGreaterThanOrEqual(3);
  });
});
