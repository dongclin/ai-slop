import type { User } from 'firebase/auth';

export type LocalDevPersonaId = 'owner' | 'friend' | 'stranger';

interface LocalDevPersona {
  id: LocalDevPersonaId;
  label: string;
  uid: string;
  email: string;
  token: string;
}

export const LOCAL_DEV_PERSONAS: Record<LocalDevPersonaId, LocalDevPersona> = {
  owner: {
    id: 'owner',
    label: 'Owner',
    uid: 'dev_owner',
    email: 'dev-owner@domain-lingo.local',
    token: 'dev-token-owner',
  },
  friend: {
    id: 'friend',
    label: 'Friend',
    uid: 'dev_friend',
    email: 'dev-friend@domain-lingo.local',
    token: 'dev-token-friend',
  },
  stranger: {
    id: 'stranger',
    label: 'Stranger (403)',
    uid: 'dev_stranger',
    email: 'stranger@domain-lingo.local',
    token: 'dev-token-stranger',
  },
};

export function isLocalDevAuthMode(): boolean {
  return typeof __LOCAL_DEV_AUTH__ !== 'undefined' && __LOCAL_DEV_AUTH__;
}

let activePersonaId: LocalDevPersonaId | null = isLocalDevAuthMode() ? 'owner' : null;
const listeners = new Set<(user: User | null) => void>();

function toFirebaseLikeUser(persona: LocalDevPersona): User {
  return {
    uid: persona.uid,
    email: persona.email,
    displayName: `Local ${persona.label}`,
    emailVerified: true,
    getIdToken: async () => persona.token,
  } as unknown as User;
}

export function getActiveLocalDevPersonaId(): LocalDevPersonaId | null {
  return isLocalDevAuthMode() ? activePersonaId : null;
}

export function getLocalDevUser(): User | null {
  if (!isLocalDevAuthMode() || !activePersonaId) return null;
  return toFirebaseLikeUser(LOCAL_DEV_PERSONAS[activePersonaId]);
}

function notify() {
  const user = getLocalDevUser();
  for (const fn of listeners) fn(user);
}

export function setLocalDevPersona(personaId: LocalDevPersonaId | null): void {
  if (!isLocalDevAuthMode()) return;
  activePersonaId = personaId;
  notify();
}

export function subscribeLocalDevAuth(cb: (user: User | null) => void): () => void {
  listeners.add(cb);
  cb(getLocalDevUser());
  return () => {
    listeners.delete(cb);
  };
}
