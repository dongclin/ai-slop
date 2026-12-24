import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { isSandboxMode, SANDBOX_USER } from '../storage/sandboxRepo';
import { revokeAccessToken } from './googleAuth';
import {
  getLocalDevUser,
  isLocalDevAuthMode,
  setLocalDevPersona,
} from './localDevAuth';

const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '',
};

let _app: FirebaseApp | null = null;
let _auth: Auth | null = null;

if (
  !isSandboxMode() &&
  !isLocalDevAuthMode() &&
  firebaseConfig.apiKey &&
  firebaseConfig.projectId
) {
  try {
    _app = initializeApp(firebaseConfig);
    _auth = getAuth(_app);
  } catch {
    // Fallback gracefully in restricted/opaque iframe environments
  }
}

const fallbackAuth = {
  get currentUser(): User | null {
    if (isLocalDevAuthMode()) return getLocalDevUser();
    if (isSandboxMode()) return SANDBOX_USER;
    return null;
  },
} as unknown as Auth;

export const app = _app as FirebaseApp;
export const auth = (_auth ?? fallbackAuth) as Auth;

export class SignInPopupFallbackError extends Error {
  readonly code: string;
  readonly standaloneUrl: string;

  constructor(code: string, message: string, standaloneUrl: string) {
    super(message);
    this.name = 'SignInPopupFallbackError';
    this.code = code;
    this.standaloneUrl = standaloneUrl;
  }
}

export function getStandaloneBrowserUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function isEmbeddedPreview(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (isLocalDevAuthMode()) {
    setLocalDevPersona('owner');
    const devUser = getLocalDevUser();
    if (!devUser) throw new Error('LOCAL_DEV_USER_UNAVAILABLE');
    return devUser;
  }

  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    throw new SignInPopupFallbackError(
      'auth/redirecting-localhost',
      'Redirecting to localhost for Google Sign-In...',
      standaloneUrl.toString()
    );
  }

  const provider = new GoogleAuthProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (isEmbeddedPreview() || code === 'auth/popup-blocked') {
      throw new SignInPopupFallbackError(
        code || 'auth/embedded-preview',
        '瀏覽器封鎖了登入視窗，請在新瀏覽器分頁開啟此網址以完成 Google 登入。',
        standaloneUrl.toString()
      );
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error(
        'Google 登入視窗已關閉；若剛剛看到「存取遭拒 / 尚未驗證」，請聯繫擁有者將你的帳號加入測試名單或發佈應用程式。'
      );
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('此網址尚未完成 Google 登入網域授權，請稍候重整再試。');
    }
    if (code) {
      throw new Error(`Google 登入失敗（${code}），請稍後再試。`);
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  revokeAccessToken();
  if (isLocalDevAuthMode()) {
    setLocalDevPersona(null);
    return;
  }
  await signOut(auth);
}
