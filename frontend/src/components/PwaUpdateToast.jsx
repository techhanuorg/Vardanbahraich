import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, CloudUpload, X } from 'lucide-react';
import { getQueuedCount, flushOfflineQueue } from '../utils/offlineQueue';
import api from '../services/api';

export default function PwaUpdateToast() {
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncBanner, setSyncBanner] = useState('');

  useEffect(() => {
    getQueuedCount().then(setQueuedCount);

    const onSwUpdate = (e) => {
      if (e.detail?.waiting) {
        setWaitingWorker(e.detail.waiting);
      }
    };
    const onOnline = () => {
      setIsOffline(false);
      flushOfflineQueue(api);
    };
    const onOffline = () => setIsOffline(true);
    const onQueueChange = (e) => {
      setQueuedCount(e.detail?.count ?? 0);
    };
    const onSynced = (e) => {
      const n = e.detail?.synced || 0;
      if (n > 0) {
        setSyncBanner(`Synced ${n} offline record${n > 1 ? 's' : ''} cleanly.`);
        setTimeout(() => setSyncBanner(''), 5000);
      }
    };

    window.addEventListener('vardan-sw-update', onSwUpdate);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('vardan-offline-queue-change', onQueueChange);
    window.addEventListener('vardan-offline-synced', onSynced);

    return () => {
      window.removeEventListener('vardan-sw-update', onSwUpdate);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('vardan-offline-queue-change', onQueueChange);
      window.removeEventListener('vardan-offline-synced', onSynced);
    };
  }, []);

  const handleRefreshApp = () => {
    if (!waitingWorker) {
      window.location.reload();
      return;
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => window.location.reload(),
        { once: true }
      );
    }
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => window.location.reload(), 1200);
  };

  if (!waitingWorker && !isOffline && queuedCount === 0 && !syncBanner) {
    return null;
  }

  return (
    <div className="fixed bottom-16 md:bottom-4 right-3 left-3 md:left-auto md:w-88 z-50 flex flex-col gap-2 pointer-events-none">
      {waitingWorker && (
        <div className="pointer-events-auto bg-blue-700 text-white rounded-lg shadow-xl border border-blue-500 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-semibold">New update available — Tap to refresh</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleRefreshApp}
              className="bg-white text-blue-800 font-bold px-2.5 py-1 rounded text-xs hover:bg-blue-50 cursor-pointer"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setWaitingWorker(null)}
              aria-label="Dismiss update banner"
              className="p-1 text-blue-100 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {(isOffline || queuedCount > 0) && (
        <div className="pointer-events-auto bg-amber-900 text-amber-50 rounded-lg shadow-lg border border-amber-700 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {isOffline ? <WifiOff className="w-4 h-4 shrink-0" /> : <CloudUpload className="w-4 h-4 shrink-0" />}
            <span>
              {isOffline ? 'Offline Mode active' : 'Online again'}
              {queuedCount > 0 ? ` • ${queuedCount} pending auto-sync` : ' • Changes saved locally'}
            </span>
          </div>
          {!isOffline && queuedCount > 0 && (
            <button
              type="button"
              onClick={() => flushOfflineQueue(api)}
              className="bg-amber-200 text-amber-950 font-bold px-2 py-0.5 rounded text-xs cursor-pointer"
            >
              Sync Now
            </button>
          )}
        </div>
      )}

      {syncBanner && (
        <div className="pointer-events-auto bg-emerald-700 text-white rounded-lg shadow-lg px-3.5 py-2 text-xs font-semibold flex items-center justify-between">
          <span>{syncBanner}</span>
          <button type="button" onClick={() => setSyncBanner('')} aria-label="Close sync alert" className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
