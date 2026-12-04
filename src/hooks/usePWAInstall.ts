import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { ALL_BACKDROP_URLS } from '../game/backgrounds';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const RUNTIME_CACHE_NAME = 'app-runtime-cache';

let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let cachedOfflineReady = false;
let swInitialized = false;
let warmPromise: Promise<boolean> | null = null;
let warmIncludedLazy = false;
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

function collectSameOriginAssetUrls(): string[] {
  if (typeof window === 'undefined') return [];
  const origin = window.location.origin;
  const urls = new Set<string>();

  const addIfCacheable = (raw: string) => {
    try {
      const parsed = new URL(raw, document.baseURI);
      if (parsed.origin !== origin) return;
      if (
        parsed.pathname.endsWith('sw.js') ||
        parsed.pathname.includes('workbox-') ||
        parsed.pathname.startsWith('/api/')
      ) {
        return;
      }
      parsed.hash = '';
      urls.add(parsed.href);
    } catch {
      // Ignore malformed URLs
    }
  };

  addIfCacheable(window.location.href);
  addIfCacheable('./');
  addIfCacheable('./manifest.webmanifest');
  addIfCacheable('./icon.svg');
  addIfCacheable('./apple-touch-icon.png');
  addIfCacheable('./pwa-192x192.png');
  addIfCacheable('./pwa-512x512.png');
  addIfCacheable('./pwa-maskable-512x512.png');

  document.querySelectorAll('script[src], link[href], img[src]').forEach((el) => {
    const src = el.getAttribute('src') || el.getAttribute('href');
    if (src) addIfCacheable(src);
  });

  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    for (const entry of entries) {
      if (entry.name) addIfCacheable(entry.name);
    }
  }

  return Array.from(urls);
}

async function warmAppRuntimeCache(includeLazyModules: boolean): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return false;
  }

  if (warmPromise && (!includeLazyModules || warmIncludedLazy)) {
    return warmPromise;
  }

  const run = async (): Promise<boolean> => {
    try {
      const extraUrls: string[] = [];

      if (includeLazyModules) {
        warmIncludedLazy = true;
        await Promise.allSettled([
          import('../components/ShopModal'),
          import('../components/ShopSpirit3DPreview'),
          import('../components/Level5Viewport'),
        ]);
        ALL_BACKDROP_URLS.forEach((raw) => {
          try {
            const parsed = new URL(raw, document.baseURI);
            if (parsed.origin === window.location.origin) {
              extraUrls.push(parsed.href);
            }
          } catch {
            // Ignore malformed URLs
          }
        });
      }

      const cache = await window.caches.open(RUNTIME_CACHE_NAME);
      const urls = Array.from(new Set([...collectSameOriginAssetUrls(), ...extraUrls]));

      // Cache in small batches to keep UI responsive on mobile devices
      const BATCH_SIZE = 6;
      for (let i = 0; i < urls.length; i += BATCH_SIZE) {
        const batch = urls.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
          batch.map(async (url) => {
            const existing = await cache.match(url, { ignoreVary: true });
            if (existing) return;
            const response = await fetch(url, { credentials: 'same-origin' });
            if (response.ok) {
              await cache.put(url, response.clone());
            }
          })
        );
      }

      return urls.length > 0;
    } catch {
      return false;
    }
  };

  warmPromise = run();
  return warmPromise;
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
          if (import.meta.env.DEV) {
            void warmAppRuntimeCache(false).then((ok) => {
              if (ok) notifyOfflineReady(true);
            });
          } else {
            notifyOfflineReady(true);
            void warmAppRuntimeCache(false);
          }
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration?.active && !import.meta.env.DEV) {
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
        .then(async () => {
          const warmed = await warmAppRuntimeCache(false);
          if (!import.meta.env.DEV || warmed) {
            notifyOfflineReady(true);
          }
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
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 15000)),
        ]);
        const warmed = await warmAppRuntimeCache(import.meta.env.DEV);
        if (reg?.active && (!import.meta.env.DEV || warmed)) {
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
        void prepareOfflineCache();
        if (outcome === 'accepted') {
          setIsInstalled(true);
          notifyPrompt(null);
          return 'accepted';
        }
        return 'dismissed';
      } catch {
        void prepareOfflineCache();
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
