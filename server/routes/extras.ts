// Notifications, the subscription (test mode) and the cost view.
import { Hono } from 'hono';
import type { BillingState, UsageSummary } from '../../shared/types';
import { type AppEnv, hasPlan, isAdmin, requireUser } from '../auth';
import { db, getUser } from '../db';
import { env } from '../env';
import { readJson, z } from '../http';
import { pushPublicKey, removeSubscription, saveSubscription, sendPush } from '../push';
import { usagePerUser, usageSummary } from '../usage';
import { HttpError, rateLimit } from '../util';
import { dailyLimit, messagesInLastDay } from './chat';

export const extras = new Hono<AppEnv>();
extras.use('*', requireUser);

// ---------- notifications ----------

extras.get('/push/key', (c) => c.json({ key: pushPublicKey() }));

extras.post('/push/subscribe', async (c) => {
  const user = c.get('user');
  const body = await readJson(
    c,
    z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(300), auth: z.string().max(300) }) }),
    'Não foi possível ativar as notificações neste dispositivo.',
  );
  if (!body.endpoint.startsWith('https://')) throw new HttpError(400, 'Não foi possível ativar as notificações neste dispositivo.');
  saveSubscription(user.id, body);
  return c.json({ ok: true });
});

extras.post('/push/unsubscribe', async (c) => {
  const user = c.get('user');
  const body = await readJson(c, z.object({ endpoint: z.string().max(1000) }));
  removeSubscription(user.id, body.endpoint);
  return c.json({ ok: true });
});

extras.post('/push/test', async (c) => {
  const user = c.get('user');
  if (!rateLimit(`push-teste:${user.id}`, 6, 600_000)) throw new HttpError(429, 'Espera um pouco antes de voltares a testar.', 'limite');
  const delivered = await sendPush(user.id, { title: 'Jung', body: 'As notificações estão a funcionar neste dispositivo.', url: '/', tag: 'teste' });
  return c.json({ delivered });
});

// ---------- subscription ----------
// Payments are simulated. The two functions below are the only place that changes a
// plan, so a real payment provider (Stripe) replaces them without touching anything else.

function billingState(userId: string): BillingState {
  const user = getUser(userId)!;
  return { plan: hasPlan(user) ? 'casal' : 'free', until: hasPlan(user) ? user.plan_until : null, priceLabel: env.couplePrice, testMode: true };
}

extras.get('/billing', (c) => c.json(billingState(c.get('user').id)));

extras.post('/billing/subscribe', (c) => {
  const user = c.get('user');
  const until = new Date(Date.now() + 30 * 86_400_000).toISOString();
  db.prepare("UPDATE users SET plan = 'casal', plan_until = ? WHERE id = ?").run(until, user.id);
  return c.json(billingState(user.id));
});

extras.post('/billing/cancel', (c) => {
  const user = c.get('user');
  db.prepare("UPDATE users SET plan = 'free', plan_until = NULL WHERE id = ?").run(user.id);
  return c.json(billingState(user.id));
});

// ---------- costs ----------

extras.get('/usage', (c) => {
  const user = c.get('user');
  const days = Math.min(90, Math.max(1, Number(c.req.query('days')) || 30));
  const admin = isAdmin(user);
  // The person who runs the app sees the total; everyone else sees only their own share.
  const summary = usageSummary(days, admin ? undefined : user.id);
  const res: UsageSummary = {
    days,
    totalUsd: summary.totalUsd,
    byKind: summary.byKind,
    perUser: admin ? usagePerUser(days) : undefined,
    dailyMessageLimit: dailyLimit(user),
    messagesToday: messagesInLastDay(user.id),
  };
  return c.json(res);
});
