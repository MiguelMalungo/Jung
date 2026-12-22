// Talks to the server. Every failure becomes an ApiFailure with a sentence that can be shown as is.
import type { ApiError, ChatContext, ChatStreamEvent } from '../shared/types';
import { ApiFailure } from './failure';
import { send } from './transport';

export { ApiFailure };

const OFFLINE = 'Sem ligação. Verifica a internet e tenta de novo.';

/** A request that never got an answer. The transport may already say why, in its own words. */
function unanswered(e: unknown): ApiFailure {
  return e instanceof ApiFailure ? e : new ApiFailure(0, OFFLINE, 'rede');
}

async function fail(res: Response): Promise<never> {
  let data: ApiError | null = null;
  try {
    data = (await res.json()) as ApiError;
  } catch {
    /* not JSON: fall through to the generic sentence */
  }
  throw new ApiFailure(res.status, data?.error ?? 'Algo correu mal. Tenta de novo.', data?.code);
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const hasBody = init.body !== undefined;
  let res: Response;
  try {
    res = await send(path, {
      method: init.method ?? (hasBody ? 'POST' : 'GET'),
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(init.body) : undefined,
    });
  } catch (e) {
    throw unanswered(e);
  }
  if (!res.ok) return fail(res);
  return (await res.json()) as T;
}

/** Fetches a file from the API and hands it to the browser to save. */
export async function download(path: string, fallbackName: string): Promise<void> {
  let res: Response;
  try {
    res = await send(path);
  } catch (e) {
    throw unanswered(e);
  }
  if (!res.ok) return fail(res);
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName;
  const address = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}

export async function upload<T>(path: string, form: FormData): Promise<T> {
  let res: Response;
  try {
    res = await send(path, { method: 'POST', body: form });
  } catch (e) {
    throw unanswered(e);
  }
  if (!res.ok) return fail(res);
  return (await res.json()) as T;
}

/** Sends a message and reports the reply as it is written. */
export async function sendChat(
  body: { text: string; context: ChatContext; attachmentIds: string[] },
  onEvent: (event: ChatStreamEvent) => void,
): Promise<void> {
  let res: Response;
  try {
    res = await send('/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw unanswered(e);
  }
  if (!res.ok) return fail(res);
  if (!res.body) throw new ApiFailure(0, OFFLINE, 'rede');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;
  const handle = (chunk: string) => {
    const data = chunk
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) return;
    try {
      const event = JSON.parse(data) as ChatStreamEvent;
      if (event.type === 'done' || event.type === 'error') finished = true;
      onEvent(event);
    } catch {
      /* a broken chunk is skipped; the final event carries the whole message anyway */
    }
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut = buffer.indexOf('\n\n');
      while (cut >= 0) {
        handle(buffer.slice(0, cut));
        buffer = buffer.slice(cut + 2);
        cut = buffer.indexOf('\n\n');
      }
    }
  } catch {
    /* connection dropped mid-reply: handled just below */
  }
  if (buffer.trim()) handle(buffer);
  if (!finished) onEvent({ type: 'error', message: 'A ligação caiu a meio da resposta. Ela fica guardada: volta a abrir a conversa daqui a pouco.' });
}

export function errorText(e: unknown): string {
  return e instanceof ApiFailure ? e.message : 'Algo correu mal. Tenta de novo.';
}
