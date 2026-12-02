import { describe, expect, it, vi } from 'vitest';
import { DebouncedAutosaver } from '../src/core/autosave';
import { translate } from '../src/locales';
import { en } from '../src/locales/en';
import { ko } from '../src/locales/ko';

describe('Autosave & i18n', () => {
  it('debounces rapid edits into a single autosave execution', () => {
    vi.useFakeTimers();
    const saver = new DebouncedAutosaver(500);
    const fn = vi.fn();

    saver.schedule(fn);
    vi.advanceTimersByTime(300);
    saver.schedule(fn);
    vi.advanceTimersByTime(300);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('maintains 100% key parity between Korean and English dictionaries', () => {
    const collectKeys = (obj: Record<string, unknown>, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === 'object' && v !== null
          ? collectKeys(v as Record<string, unknown>, `${prefix}${k}.`)
          : [`${prefix}${k}`]
      );

    const koKeys = collectKeys(ko).sort();
    const enKeys = collectKeys(en).sort();
    expect(koKeys).toEqual(enKeys);
  });

  it('interpolates parameters in translate()', () => {
    expect(translate('ko', 'pdf.pageLabel', { num: 3 })).toBe('3 페이지');
    expect(translate('en', 'pdf.pageLabel', { num: 3 })).toBe('Page 3');
  });
});
