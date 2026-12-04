import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let cachedOfflineReady = false;
let swInitialized = false;
const promptListeners = new Set<(ev: BeforeInstallPromptEvent | null) => void>();
const offlineListeners = new Set<(ready: boolean) => void>();

function notifyPrompt(ev: BeforeInstallPromptEvent | null) {
  cachedDeferredPrompt = ev;
  promptListeners.forEach((fn) => fn(ev));
}

function notifyOfflineReady(ready: boolean) {
  cachedOfflineReady = ready;
  offlineListeners.forEach((fn) => fn(ready));
}

function ensurePwaListeners() {
  if (swInitialized || typeof window === 'undefined') return;
  swInitialized = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    notifyPrompt(e as BeforeInstallPromptEvent);
  });

  window.addEventListener('appinstalled', () => {
    notifyPrompt(null);
  });

  if ('serviceWorker' in navigator) {
    try {
      registerSW({
        immediate: true,
        onOfflineReady() {
          notifyOfflineReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration?.active) {
            notifyOfflineReady(true);
          }
        },
      });
    } catch {
      // Ignore SW registration errors in restricted contexts
    }
  }
}

ensurePwaListeners();

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    cachedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [offlineReady, setOfflineReady] = useState(cachedOfflineReady);
  const [preparingOffline, setPreparingOffline] = useState(false);

  useEffect(() => {
    ensurePwaListeners();

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsAndroid(/android/.test(ua));
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    const onPromptChange = (ev: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(ev);
    };
    const onOfflineChange = (ready: boolean) => {
      setOfflineReady(ready);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    promptListeners.add(onPromptChange);
    offlineListeners.add(onOfflineChange);
    window.addEventListener('appinstalled', onAppInstalled);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(() => {
          notifyOfflineReady(true);
        })
        .catch(() => {
          // Ignore if SW not ready yet
        });
    }

    return () => {
      promptListeners.delete(onPromptChange);
      offlineListeners.delete(onOfflineChange);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const prepareOfflineCache = useCallback(async () => {
    setPreparingOffline(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
        ]);
        if (reg?.active) {
          notifyOfflineReady(true);
          return true;
        }
      }
    } catch {
      // Ignore cache warm errors
    } finally {
      setPreparingOffline(false);
    }
    return cachedOfflineReady;
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          setIsInstalled(true);
          notifyPrompt(null);
          return 'accepted';
        }
        return 'dismissed';
      } catch {
        return 'unavailable';
      }
    }
    await prepareOfflineCache();
    return 'unavailable';
  }, [deferredPrompt, prepareOfflineCache]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isAndroid,
    isIOS,
    isInIframe,
    offlineReady,
    preparingOffline,
    install,
  };
}
