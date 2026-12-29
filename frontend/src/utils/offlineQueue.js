const DB_NAME = 'vardan_hospital_offline';
const DB_VERSION = 1;
const STORE_NAME = 'mutation_queue';

export const OFFLINE_QUEUEABLE_PATHS = [
  '/patients',
  '/appointments',
  '/prescriptions',
  '/pharmacy/sales',
  '/emergency',
  '/epd'
];

export function isOfflineQueueableUrl(url = '') {
  return OFFLINE_QUEUEABLE_PATHS.some((prefix) => url === prefix || url.startsWith(prefix + '?'));
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB unavailable'));
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
}

function notifyQueueChange(count) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vardan-offline-queue-change', { detail: { count } }));
  }
}

export async function listQueuedMutations() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => a.createdAt - b.createdAt));
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    return [];
  }
}

export async function getQueuedCount() {
  const list = await listQueuedMutations();
  return list.length;
}

export async function enqueueMutation({ url, method = 'post', data = null, label = '' }) {
  const db = await openDb();
  const item = {
    id: 'oq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    url,
    method: method.toLowerCase(),
    data,
    label: label || `${method.toUpperCase()} ${url}`,
    createdAt: Date.now()
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'SyncManager' in window) {
    navigator.serviceWorker.ready
      .then((reg) => reg.sync?.register('sync-vardan-queue').catch(() => {}))
      .catch(() => {});
  }

  const count = await getQueuedCount();
  notifyQueueChange(count);
  return { item, count };
}

export async function removeQueuedMutation(id) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {}
}

let flushingPromise = null;

export async function flushOfflineQueue(axiosInstance) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, remaining: await getQueuedCount() };
  }
  if (flushingPromise) return flushingPromise;

  flushingPromise = (async () => {
    const items = await listQueuedMutations();
    let synced = 0;

    for (const item of items) {
      try {
        await axiosInstance({
          url: item.url,
          method: item.method || 'post',
          data: item.data,
          headers: { 'x-offline-replay': '1' }
        });
        await removeQueuedMutation(item.id);
        synced++;
      } catch (err) {
        if (err.response && err.response.status >= 400 && err.response.status < 500) {
          // Permanent validation/conflict error — drop from queue so it doesn't block later items
          await removeQueuedMutation(item.id);
        } else {
          // Still offline / server unreachable — stop flushing for now
          break;
        }
      }
    }

    const remaining = await getQueuedCount();
    notifyQueueChange(remaining);
    if (synced > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vardan-offline-synced', { detail: { synced, remaining } }));
    }
    return { synced, remaining };
  })();

  try {
    return await flushingPromise;
  } finally {
    flushingPromise = null;
  }
}

export function initOfflineSyncListeners(axiosInstance) {
  if (typeof window === 'undefined') return;
  window.addEventListener('online', () => {
    flushOfflineQueue(axiosInstance);
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'FLUSH_OFFLINE_QUEUE') {
        flushOfflineQueue(axiosInstance);
      }
    });
  }
  if (navigator.onLine) {
    flushOfflineQueue(axiosInstance);
  }
}
