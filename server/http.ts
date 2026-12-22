// Small helpers shared by the routes.
import type { Context } from 'hono';
import * as z from 'zod/v4';
import { HttpError } from './util';

/** Reads and validates a JSON body. Anything that does not fit is a 400 in plain Portuguese. */
export async function readJson<S extends z.ZodType>(c: Context, schema: S, message = 'Os dados enviados não estão corretos.'): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, message, 'dados');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, message, 'dados');
  return parsed.data;
}

export function clientIp(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
  return incoming?.socket?.remoteAddress ?? 'local';
}

export { z };
