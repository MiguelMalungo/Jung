// Chooses between the real model and the stand-in, and keeps checking: as soon as
// Claude credentials appear (browser sign-in or a key), the app switches by itself.
import type { AiMode } from '../../shared/types';
import { env, paidOnHold } from '../env';
import { background } from '../util';
import { connectClaude } from './claude';
import { DemoProvider } from './demo';
import { AiError, type AiProvider } from './types';

const demo = new DemoProvider();
let real: AiProvider | null = null;
let lastCheck = 0;
let checking: Promise<void> | null = null;

/** Claude is looked for only when nothing says to stay with the examples. */
function mayUseClaude(): boolean {
  return env.aiMode !== 'demo' && !paidOnHold();
}

async function check(): Promise<void> {
  lastCheck = Date.now();
  // On hold, not even the free "are the credentials valid?" request is sent.
  if (!mayUseClaude()) {
    real = null;
    return;
  }
  const provider = await connectClaude();
  if (provider && !real) console.log(`[ia] Claude ligado. Modelo: ${env.model}`);
  if (!provider && real) console.log('[ia] Claude deixou de responder. A usar o modo de demonstração.');
  real = provider;
}

export async function initAi(): Promise<void> {
  await check();
  if (paidOnHold()) console.log('[ia] Serviços pagos em espera: o Claude não é contactado. Modo de demonstração (respostas de exemplo).');
  else if (!real) console.log('[ia] Sem credenciais do Claude: modo de demonstração (respostas de exemplo).');
  // While in demonstration mode, look again every two minutes.
  background(
    setInterval(() => {
      if (!real && mayUseClaude() && !checking) {
        checking = check().finally(() => {
          checking = null;
        });
      }
    }, 120_000),
  );
}

export function ai(): AiProvider {
  return real ?? demo;
}

export function aiMode(): AiMode {
  return real ? 'claude' : 'demo';
}

/** Called when a real call fails for credentials or credits: fall back to the stand-in and re-check soon. */
export function reportAiFailure(e: unknown): void {
  if (e instanceof AiError && (e.code === 'credenciais' || e.code === 'creditos')) {
    console.warn(`[ia] ${e.message} A usar o modo de demonstração até voltar a funcionar.`);
    real = null;
    lastCheck = 0;
  }
}

/**
 * Runs a model call. If the real model fails for credentials or credits, the stand-in
 * answers instead, so the person is never left with a broken screen.
 */
export async function withAi<T>(fn: (provider: AiProvider) => Promise<T>): Promise<{ value: T; mode: AiMode }> {
  const provider = ai();
  try {
    return { value: await fn(provider), mode: provider.mode };
  } catch (e) {
    if (provider.mode === 'claude' && e instanceof AiError && (e.code === 'credenciais' || e.code === 'creditos')) {
      reportAiFailure(e);
      return { value: await fn(demo), mode: 'demo' };
    }
    throw e;
  }
}

export { AiError };
export const _lastCheck = () => lastCheck;
