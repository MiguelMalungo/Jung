// Notifications sent to the phone (Web Push). The signing keys are created on the
// first start and kept in the database, so there is nothing to configure.
import { WebPushError, generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import { db, getSetting, nowIso, setSetting } from './db';
import { env } from './env';

let publicKeyValue = '';

export function initPush(): void {
  let pub = getSetting('vapid_public');
  let priv = getSetting('vapid_private');
  if (!pub || !priv) {
    const keys = generateVAPIDKeys();
    pub = keys.publicKey;
    priv = keys.privateKey;
    setSetting('vapid_public', pub);
    setSetting('vapid_private', priv);
  }
  setVapidDetails(env.vapidSubject, pub, priv);
  publicKeyValue = pub;
}

export function pushPublicKey(): string {
  return publicKeyValue;
}

export function saveSubscription(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }): void {
  db.prepare(
    `INSERT INTO push_subscriptions (endpoint, user_id, keys_json, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, keys_json = excluded.keys_json`,
  ).run(sub.endpoint, userId, JSON.stringify(sub.keys), nowIso());
}

export function removeSubscription(userId: string, endpoint: string): void {
  db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').run(endpoint, userId);
}

export function hasSubscription(userId: string): boolean {
  return !!db.prepare('SELECT 1 FROM push_subscriptions WHERE user_id = ? LIMIT 1').get(userId);
}

export interface PushPayload {
  title: string;
  body: string;
  /** Path inside the app to open when the notification is tapped. */
  url: string;
  tag?: string;
}

/** Returns how many devices accepted the notification. Dead subscriptions are removed. */
export async function sendPush(userId: string, payload: PushPayload): Promise<number> {
  const subs = db.prepare('SELECT endpoint, keys_json FROM push_subscriptions WHERE user_id = ?').all(userId) as { endpoint: string; keys_json: string }[];
  let delivered = 0;
  for (const s of subs) {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: JSON.parse(s.keys_json) }, JSON.stringify(payload), { TTL: 6 * 3600 });
      delivered++;
    } catch (e) {
      const status = e instanceof WebPushError ? e.statusCode : 0;
      if (status === 404 || status === 410) {
        db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(s.endpoint);
      } else {
        console.warn('[notificações] envio falhou:', status || (e as Error).message);
      }
    }
  }
  return delivered;
}
