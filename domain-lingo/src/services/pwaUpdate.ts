import { useEffect, useState } from 'react';

const PWA_UPDATE_EVENT = 'domain-english:pwa-update-ready';
let updateReady = false;
let initialized = false;

/**
 * Listens for Service Worker updates non-destructively (never force-reloading mid-study session).
 * Only signals an available update if a prior controller already existed (avoids first-visit churn).
 */
export function initPwaUpdateListener(): void {
  if (
    initialized ||
    typeof window === 'undefined' ||
    (globalThis as { __DOMAIN_LINGO_SANDBOX__?: boolean }).__DOMAIN_LINGO_SANDBOX__
  ) {
    return;
  }
  let sw: ServiceWorkerContainer | undefined;
  try {
    if (!('serviceWorker' in navigator)) return;
    sw = navigator.serviceWorker;
  } catch {
    return;
  }
  if (!sw) return;
  initialized = true;

  // On Cloud Run preview URLs, always unregister stale Service Workers so new builds appear immediately
  if (window.location.hostname.startsWith('preview---')) {
    void sw
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
    if ('caches' in window) {
      void window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
        .catch(() => undefined);
    }
    return;
  }

  const hadController = Boolean(sw.controller);

  sw.addEventListener('controllerchange', () => {
    if (!hadController) return;
    updateReady = true;
    window.dispatchEvent(new CustomEvent(PWA_UPDATE_EVENT));
  });

  const checkForSwUpdate = () => {
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.update())
      .catch(() => {
        // Ignore transient offline errors when checking for SW updates
      });
  };

  window.addEventListener('load', checkForSwUpdate);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForSwUpdate();
    }
  });
}

export function usePwaUpdate() {
  const [available, setAvailable] = useState(updateReady);

  useEffect(() => {
    const onUpdate = () => setAvailable(true);
    window.addEventListener(PWA_UPDATE_EVENT, onUpdate);
    return () => window.removeEventListener(PWA_UPDATE_EVENT, onUpdate);
  }, []);

  const applyUpdate = () => {
    window.location.reload();
  };

  return { updateAvailable: available, applyUpdate };
}
