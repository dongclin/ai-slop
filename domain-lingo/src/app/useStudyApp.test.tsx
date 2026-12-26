import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInMock = vi.fn();

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (user: null) => void) => {
    cb(null);
    return () => {};
  },
}));

vi.mock('../services/firebase', () => ({
  auth: { currentUser: null },
  getStandaloneBrowserUrl: () => 'https://example.run.app/',
  isEmbeddedPreview: () => false,
  SignInPopupFallbackError: class extends Error {
    code = '';
    standaloneUrl = '';
  },
  signInWithGoogle: (...args: unknown[]) => signInMock(...args),
  signOutUser: vi.fn(),
}));

import { formatUserError, useStudyApp } from './useStudyApp';

describe('useStudyApp guest isolation & error sanitization', () => {
  beforeEach(() => {
    signInMock.mockReset();
  });

  it('sanitizes raw Firestore JSON errors cleanly (C3)', () => {
    expect(
      formatUserError(
        new Error('{"code":"permission-denied","operationType":"write"}'),
        'fallback'
      )
    ).toBe('資料同步暫時失敗，請確認網路連線或重新登入後再試。');
  });

  // Guards guest isolation and ensures new sessions default to detail display mode.
  it('starts logged-out visitors with zero preloaded personal cards and detail display mode by default', () => {
    const { result } = renderHook(() => useStudyApp());
    expect(result.current.cards).toHaveLength(0);
    expect(result.current.displayMode).toBe('detail');
    expect(signInMock).not.toHaveBeenCalled();
  });
});
