import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractSpreadsheetId } from '../domain/validation';

const signInMock = vi.fn();

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (user: null) => void) => {
    cb(null);
    return () => {};
  },
}));

vi.mock('../services/firebase', () => ({
  auth: { currentUser: null },
  db: {},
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

  it('sanitizes Firestore JSON and raw Google Workspace API errors cleanly (C3)', () => {
    expect(
      formatUserError(
        new Error('{"code":"permission-denied","operationType":"write"}'),
        'fallback'
      )
    ).toBe('資料同步暫時失敗，請確認網路連線或重新登入後再試。');

    expect(
      formatUserError(
        new Error('Google Workspace API Error (400): {"error":{"message":"raw"}}'),
        'fallback'
      )
    ).toBe('讀取 Google 試算表失敗，請確認試算表權限與網路連線後再試。');
  });

  it('extracts spreadsheet IDs safely from full Google Sheets URLs or bare IDs', () => {
    expect(
      extractSpreadsheetId(
        'https://docs.google.com/spreadsheets/d/example_sheet_id_1234567890_demo/edit#gid=0'
      )
    ).toBe('example_sheet_id_1234567890_demo');
    expect(extractSpreadsheetId('sheet_id_1234567890')).toBe('sheet_id_1234567890');
    expect(extractSpreadsheetId('javascript:alert(1)')).toBe('');
  });

  it('starts logged-out visitors with zero preloaded personal cards and no personal Sheet URL', () => {
    const { result } = renderHook(() => useStudyApp());
    expect(result.current.cards).toHaveLength(0);
    expect(result.current.spreadsheetUrl).toBeNull();
    expect(signInMock).not.toHaveBeenCalled();
  });
});
