import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import type { AppSettings, Batch, Bin, Collection, User, WasteReport } from '../types';

interface State {
  bins: Bin[];
  reports: WasteReport[];
  collections: Collection[];
  batches: Batch[];
  settings: AppSettings;
}

interface SmartBinContextType extends State {
  /** The signed-in user, or null when signed out. */
  user: User | null;
  /** False until the first check of whether a session exists has finished. */
  ready: boolean;
  /** Fetches the latest data. Call it after any change you make. */
  refresh: () => Promise<void>;
  /** Re-checks who is signed in. Call it right after signing in or setting up. */
  reload: () => Promise<void>;
  logout: () => Promise<void>;
}

const empty: State = { bins: [], reports: [], collections: [], batches: [], settings: { demoMode: false } };
const POLL_MS = 30_000;

const SmartBinContext = createContext<SmartBinContextType | undefined>(undefined);

export const SmartBinProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State>(empty);

  const refresh = useCallback(async () => {
    try {
      setState(await api.get<State>('/state'));
    } catch (e) {
      // The session ended (signed out elsewhere, deactivated, or expired).
      if (e instanceof ApiError && e.status === 401) {
        setUser(null);
        setState(empty);
      }
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const me = await api.get<{ user: User }>('/auth/me');
      setUser(me.user);
      await refresh();
    } catch {
      setUser(null);
      setState(empty);
    } finally {
      setReady(true);
    }
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      setState(empty);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Keep the page current while someone is looking at it, so a bin that fills up shows without a manual reload.
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [user, refresh]);

  return <SmartBinContext.Provider value={{ ...state, user, ready, refresh, reload, logout }}>{children}</SmartBinContext.Provider>;
};

export const useSmartBinContext = () => {
  const context = useContext(SmartBinContext);
  if (!context) {
    throw new Error('useSmartBinContext must be used within a SmartBinProvider');
  }
  return context;
};
