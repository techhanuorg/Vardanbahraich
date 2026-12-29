import { useState, useEffect, useCallback } from 'react';

let savedDeferredPrompt = null;
const promptListeners = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    savedDeferredPrompt = e;
    promptListeners.forEach((fn) => fn(e));
  });

  window.addEventListener('appinstalled', () => {
    savedDeferredPrompt = null;
    promptListeners.forEach((fn) => fn(null));
  });
}

function detectPlatform() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function checkIsStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
    window.navigator.standalone === true
  );
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(() => savedDeferredPrompt);
  const [isStandalone, setIsStandalone] = useState(checkIsStandalone);
  const [platform] = useState(detectPlatform);

  useEffect(() => {
    const onPromptChange = (ev) => {
      setDeferredPrompt(ev);
    };
    promptListeners.add(onPromptChange);

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const onModeChange = () => setIsStandalone(checkIsStandalone());
    mediaQuery?.addEventListener?.('change', onModeChange);

    const onInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      promptListeners.delete(onPromptChange);
      mediaQuery?.removeEventListener?.('change', onModeChange);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) {
      return { outcome: 'manual' };
    }
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        savedDeferredPrompt = null;
        setDeferredPrompt(null);
      }
      return { outcome: choice?.outcome || 'dismissed' };
    } catch (err) {
      return { outcome: 'manual' };
    }
  }, [deferredPrompt]);

  return {
    canPromptNative: Boolean(deferredPrompt),
    isStandalone,
    platform,
    promptInstall
  };
}
