import { isDemoMode } from '../config';
import { supabase } from './supabase';

export type PushState = 'unsupported' | 'needs-install' | 'not-configured' | 'denied' | 'off' | 'on';

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function b64ToBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!navigator.serviceWorker) return undefined;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<undefined>((r) => setTimeout(() => r(undefined), 3000)),
  ]);
}

export async function getPushConfig(): Promise<{ publicKey: string | null; configured: boolean }> {
  try {
    const r = await fetch('/api/push-config');
    if (!r.ok) throw new Error();
    return await r.json();
  } catch {
    return { publicKey: null, configured: false };
  }
}

export async function getPushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIos() && !isStandalone() ? 'needs-install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) return 'on';
  const cfg = await getPushConfig();
  return cfg.configured ? 'off' : 'not-configured';
}

async function saveSubscription(sub: PushSubscription, playerId: string | null) {
  if (isDemoMode || !supabase) return;
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: sub.endpoint, p256dh: json.keys!.p256dh, auth: json.keys!.auth, player_id: playerId },
    { onConflict: 'endpoint' },
  );
  if (error) throw new Error(error.message);
}

export async function enablePush(playerId: string): Promise<void> {
  const cfg = await getPushConfig();
  if (!cfg.publicKey) throw new Error('Push ist noch nicht eingerichtet (Trainer-Bereich → Setup)');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Benachrichtigungen wurden nicht erlaubt');
  const reg = await registration();
  if (!reg) throw new Error('Service Worker nicht aktiv');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.publicKey) as BufferSource });
  await saveSubscription(sub, playerId);
}

export async function disablePush(): Promise<void> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  if (!isDemoMode && supabase) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

/** Nach Spielerwechsel das Abo dieses Geräts dem neuen Spieler zuordnen. */
export async function syncPushPlayer(playerId: string | null): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await registration();
  const sub = await reg?.pushManager?.getSubscription();
  if (sub) await saveSubscription(sub, playerId).catch(() => {});
}

export async function sendTestPush(): Promise<void> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) throw new Error('Auf diesem Gerät nicht aktiviert');
  const r = await fetch('/api/push-test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
}

/** Neue VAPID-Schlüssel im Browser erzeugen (für die Einrichtung in Vercel). */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { publicKey: b64url(raw), privateKey: jwk.d! };
}
