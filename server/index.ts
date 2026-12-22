// Start-up: database, notifications, the AI connection, the minute-by-minute scheduler, the server.
import { serve } from '@hono/node-server';
import { initAi } from './ai';
import { createApp } from './app';
import { migrate } from './db';
import { env, hasOpenAiKey, paidOnHold } from './env';
import { initPush } from './push';
import { startScheduler } from './scheduler';

migrate();
initPush();
await initAi();
startScheduler();

const app = createApp();

serve({ fetch: app.fetch, port: env.port, hostname: env.host }, (info) => {
  console.log(`[jung] servidor em http://localhost:${info.port} (${env.isProd ? 'produção' : 'desenvolvimento'})`);
  if (paidOnHold()) {
    console.log('[jung] serviços pagos em espera (JUNG_PAID_SERVICES=hold): o Claude e a OpenAI não são contactados, mesmo que existam chaves neste computador.');
  } else {
    console.log(`[jung] voz, transcrição e imagens por IA: ${hasOpenAiKey() ? 'ligadas (OpenAI)' : 'desligadas (voz do telemóvel e arte simbólica)'}`);
  }
  if (env.login === 'off') {
    console.log('[jung] entrada direta (JUNG_LOGIN=off): a app abre sem conta, como uma só pessoa, e só responde a este computador.');
  } else if (env.loginOffRefused) {
    console.warn('[jung] JUNG_LOGIN=off foi ignorado: só vale neste computador, em desenvolvimento. O início de sessão continua ligado.');
  }
});
