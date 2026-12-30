export function buildRoomUrl(roomCode: string): string {
  try {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('room', roomCode.toUpperCase());
    return url.toString();
  } catch {
    return `https://family-tycoon.vercel.app/?room=${encodeURIComponent(roomCode.toUpperCase())}`;
  }
}

export function buildWhatsAppTurnNudgeUrl(params: {
  targetName: string;
  roomName: string;
  roomCode: string;
  dayNumber: number;
  turnNumber: number;
  whatsappNumber?: string;
}): string {
  const roomUrl = buildRoomUrl(params.roomCode);
  const text = `🎲 ${params.targetName}, it's your turn in "${params.roomName}" (Day ${params.dayNumber} • Turn ${params.turnNumber})!\nTap to roll: ${roomUrl}`;
  const digits = params.whatsappNumber?.replace(/\D/g, '') ?? '';
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppLobbyInviteUrl(params: {
  hostName: string;
  roomName: string;
  roomCode: string;
}): string {
  const roomUrl = buildRoomUrl(params.roomCode);
  const text = `🎩 ${params.hostName} started a Family Tycoon Monopoly game: "${params.roomName}"!\nJoin Code: ${params.roomCode}\nTap to join: ${roomUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function subscribeBrowserToPush(
  vapidPublicKey: string
): Promise<PushSubscriptionJSON> {
  if (!isWebPushSupported()) {
    throw new Error(
      'Push notifications require Chrome/Edge or iPhone Safari after tapping Share → Add to Home Screen.'
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was declined. You can enable it in browser settings.');
  }

  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  return sub.toJSON();
}
