/**
 * Light / Dark Theme Service & Toggle TDD Suite
 *
 * High-level purpose:
 * - Verifies initial theme follows OS `prefers-color-scheme` when unset,
 *   while honoring an explicit user choice stored in `localStorage`.
 * - Verifies `applyThemeToDocument` toggles `.dark` on <html>, updates the PWA
 *   `<meta name="theme-color">` bar, and never crashes in restricted iframes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyThemeToDocument,
  persistTheme,
  resolveInitialTheme,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  THEME_STORAGE_KEY,
} from './theme';

function mockMatchMedia(matchesDark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? matchesDark : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

describe('Light / Dark Theme Service', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    document.head.innerHTML = `<meta name="theme-color" content="${THEME_COLOR_LIGHT}" />`;
  });

  it('defaults to OS prefers-color-scheme when no localStorage preference exists, and prefers saved choice when present', () => {
    mockMatchMedia(true);
    expect(resolveInitialTheme()).toBe('dark');

    mockMatchMedia(false);
    expect(resolveInitialTheme()).toBe('light');

    // Explicit user preference overrides OS dark mode
    mockMatchMedia(true);
    persistTheme('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(resolveInitialTheme()).toBe('light');
  });

  it('applies .dark class, color-scheme, and PWA theme-color meta cleanly without throwing if storage is blocked', () => {
    applyThemeToDocument('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
    ).toBe(THEME_COLOR_DARK);

    applyThemeToDocument('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
    ).toBe(THEME_COLOR_LIGHT);

    // Opaque iframe where localStorage throws must degrade gracefully
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(() => persistTheme('dark')).not.toThrow();
    spy.mockRestore();
  });
});
