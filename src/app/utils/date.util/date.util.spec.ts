import { FormControl } from '@angular/forms';
import { formatDate, noPastDateValidator, parseLocalDate } from './date.util';

describe('Date utilities', () => {
  it('round-trips an API date without timezone conversion', () => {
    expect(formatDate(parseLocalDate('2026-12-10'))).toBe('2026-12-10');
  });

  it('rejects a date before today', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect(noPastDateValidator()(new FormControl(yesterday))).toEqual({ pastDate: true });
  });
});
