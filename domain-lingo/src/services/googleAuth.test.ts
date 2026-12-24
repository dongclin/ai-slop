import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAccessToken,
  fetchWorkspaceApi,
  getAccessToken,
  hasValidAccessToken,
  SCOPES,
  setAccessToken,
} from './googleAuth';

describe('googleAuth GSI token manager', () => {
  beforeEach(() => {
    clearAccessToken();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearAccessToken();
  });

  it('requests least-privilege spreadsheets.readonly scope only', () => {
    expect(SCOPES).toEqual([
      'https://www.googleapis.com/auth/spreadsheets.readonly',
    ]);
  });

  it('caches token strictly in memory and never writes to localStorage or sessionStorage', async () => {
    setAccessToken('ephemeral-test-token', 3600);
    expect(hasValidAccessToken()).toBe(true);
    expect(await getAccessToken({ interactive: false })).toBe(
      'ephemeral-test-token'
    );
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('throws Not authenticated in non-interactive mode when empty', async () => {
    await expect(getAccessToken({ interactive: false })).rejects.toThrow(
      'Not authenticated'
    );
  });

  it('purges in-memory token on 401 Unauthorized response', async () => {
    setAccessToken('expired-token', 3600);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Unauthorized', { status: 401, statusText: 'Unauthorized' })
    );

    await expect(
      fetchWorkspaceApi('https://sheets.googleapis.com/v4/spreadsheets/abc', {}, { interactive: false })
    ).rejects.toThrow(/401 Unauthorized/);

    expect(hasValidAccessToken()).toBe(false);
  });

  it('purges in-memory token on 403 insufficient scope response', async () => {
    setAccessToken('unscoped-token', 3600);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('ACCESS_TOKEN_SCOPE_INSUFFICIENT', {
        status: 403,
        statusText: 'Forbidden',
      })
    );

    await expect(
      fetchWorkspaceApi(
        'https://sheets.googleapis.com/v4/spreadsheets/abc',
        {},
        { interactive: false }
      )
    ).rejects.toThrow(/403/);

    expect(hasValidAccessToken()).toBe(false);
  });
});
