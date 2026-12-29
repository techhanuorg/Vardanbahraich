import api from '../services/api';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function getCurrentPushSubscription() {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function subscribeDeviceToPush(deviceLabel = '') {
  if (!isPushSupported()) {
    throw new Error('Push notifications are not supported in this browser.');
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    throw new Error('Notification permission denied. Please enable notifications in browser settings.');
  }

  const reg = await navigator.serviceWorker.ready;
  const keyRes = await api.get('/push/vapid-public-key');
  const publicKey = keyRes.data?.data?.publicKey;
  if (!publicKey) {
    throw new Error('Server VAPID key missing');
  }

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
  }

  const label = deviceLabel || (/Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Mobile PWA' : 'Desktop/Laptop PWA');
  await api.post('/push/subscribe', {
    subscription: sub.toJSON(),
    deviceLabel: label
  });

  return sub;
}

export async function unsubscribeDeviceFromPush() {
  const sub = await getCurrentPushSubscription();
  if (!sub) return false;
  await api.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
  return true;
}
