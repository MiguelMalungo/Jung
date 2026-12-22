// How the app reaches its server: over the network, at the address the app itself came
// from. The build that has no server puts browser/transport.ts in this file's place.

/** False here. True where the server code runs in the page itself and nothing leaves the device. */
export const inBrowser: boolean = false;

/** Sends one request to the API. `path` starts after "/api". Rejects when the server cannot be reached. */
export function send(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`/api${path}`, { ...init, credentials: 'same-origin' });
}
