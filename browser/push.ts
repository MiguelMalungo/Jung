// Notifications, in the build that runs inside the browser (in place of server/push.ts):
// there are none. Sending one takes a server that is awake when the person is not. The
// app says so (capability `push` is false there) and prepares the ritual when it is opened.

export function initPush(): void {
  /* nothing to set up */
}

export function pushPublicKey(): string {
  return '';
}

export function saveSubscription(_userId: string, _sub: { endpoint: string; keys: { p256dh: string; auth: string } }): void {
  /* no one to send to it */
}

export function removeSubscription(_userId: string, _endpoint: string): void {
  /* none were kept */
}

export function hasSubscription(_userId: string): boolean {
  return false;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export async function sendPush(_userId: string, _payload: PushPayload): Promise<number> {
  return 0;
}
