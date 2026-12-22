import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/instrument-sans/wght.css';
import './styles/base.css';
import './styles/app.css';
import './styles/art.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { inBrowser } from './transport';

// The address the app is served under: "/" on its own server, "/<repository>/" on a host
// that only serves files.
const base = import.meta.env.BASE_URL;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, staleTime: 20_000 },
  },
});

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={base === '/' ? undefined : base.replace(/\/$/, '')}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// The service worker receives the morning notification and opens the app from it. Where the
// app runs without a server ("local"), it also keeps the app's own files, so that the app
// opens with no connection.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js${inBrowser ? '?local=1' : ''}`).catch(() => {
      /* the app works without it */
    });
  });
}
