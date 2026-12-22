// Stands in for hono/body-limit in the browser-only build. The original measures the
// body by wrapping it in a stream, which Safari and Firefox do not accept for a request
// made inside the page. Here the whole body is already in memory, so it is measured directly.
import type { Context, MiddlewareHandler } from 'hono';

interface Options {
  maxSize: number;
  onError?: (c: Context) => Response | Promise<Response>;
}

export function bodyLimit(options: Options): MiddlewareHandler {
  return async (c, next) => {
    let size = 0;
    try {
      size = (await c.req.raw.clone().arrayBuffer()).byteLength;
    } catch {
      size = 0;
    }
    if (size > options.maxSize) return options.onError ? options.onError(c) : c.text('Payload Too Large', 413);
    await next();
  };
}
