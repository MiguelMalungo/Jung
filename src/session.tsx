// Who is signed in, and what this installation can do (real AI or demonstration, voice, images).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext } from 'react';
import type { Capabilities, Me, MeResponse } from '../shared/types';
import { ApiFailure, api } from './api';

export const ME_KEY = ['me'] as const;
/** Set once the opening sequence has been watched or skipped on this device. */
export const INTRO_SEEN = 'jung.intro';

export function useMeQuery() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: () => api<MeResponse>('/me'),
    // "Not signed in" is an answer, not a failure, and so is "already open in another tab".
    // Anything else (the server still starting, a dropped connection) is tried again for a
    // few seconds before saying so, and then keeps being tried quietly while the message is on screen.
    retry: (count, error) => !(error instanceof ApiFailure && (error.status === 401 || error.code === 'aberta')) && count < 5,
    retryDelay: (attempt) => Math.min(600 * 2 ** attempt, 2500),
    refetchInterval: (query) => {
      const error = query.state.error;
      if (query.state.status !== 'error') return false;
      return error instanceof ApiFailure && error.status === 401 ? false : 4000;
    },
    staleTime: 60_000,
  });
}

/** Stores a fresh copy of the account after a change, so every screen sees it at once. */
export function useSetMe(): (me: MeResponse | null) => void {
  const qc = useQueryClient();
  return useCallback(
    (me) => {
      if (me) qc.setQueryData(ME_KEY, me);
      else void qc.resetQueries({ queryKey: ME_KEY });
    },
    [qc],
  );
}

const SessionContext = createContext<MeResponse | null>(null);
export const SessionProvider = SessionContext.Provider;

export function useSession(): { user: Me; capabilities: Capabilities } {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession fora de uma sessão');
  return value;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}
