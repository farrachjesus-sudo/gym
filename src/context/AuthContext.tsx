import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Preferences, User } from '../domain/models';
import * as api from '../data/api';
import { initStore, useDb } from '../data/store';
import { AudioEngine } from '../services/audio/AudioEngine';

interface AuthValue {
  ready: boolean;
  user: User | null;
  prefs: Preferences;
  signIn: (email: string, password: string) => Promise<User>;
  signOut: () => Promise<void>;
  setUser: (u: User | null) => void;
  updatePrefs: (p: Partial<Preferences>) => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const db = useDb();

  useEffect(() => {
    (async () => {
      await initStore();
      const u = await api.restoreSession();
      setUserId(u?.id ?? null);
      setReady(true);
    })();
  }, []);

  // Siempre la versión más reciente del usuario (p. ej. si el admin lo suspende).
  const user = useMemo(() => db.users.find((u) => u.id === userId) ?? null, [db.users, userId]);
  // Un cliente suspendido pierde la sesión inmediatamente.
  useEffect(() => {
    if (user && user.role === 'client' && user.status !== 'active') { api.logout(); setUserId(null); }
  }, [user]);

  const prefs = useMemo(() => api.getPreferences(user?.id), [db.preferences, user?.id]);
  useEffect(() => {
    AudioEngine.setMusicVolume(prefs.musicVolume);
    AudioEngine.setFxVolume(prefs.fxVolume);
  }, [prefs.musicVolume, prefs.fxVolume]);

  const signIn = useCallback(async (email: string, password: string) => {
    const u = await api.login(email, password);
    setUserId(u.id);
    return u;
  }, []);
  const signOut = useCallback(async () => {
    AudioEngine.stopAll();
    await api.logout();
    setUserId(null);
  }, []);
  const setUser = useCallback((u: User | null) => setUserId(u?.id ?? null), []);
  const updatePrefs = useCallback(async (p: Partial<Preferences>) => { if (user) await api.setPreferences(user, p); }, [user]);

  const value = useMemo(() => ({ ready, user, prefs, signIn, signOut, setUser, updatePrefs }), [ready, user, prefs, signIn, signOut, setUser, updatePrefs]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuera de AuthProvider');
  return v;
}

/** Devuelve el usuario autenticado (las pantallas protegidas solo se montan con sesión). */
export function useMe(): User {
  const { user } = useAuth();
  if (!user) throw new Error('Sin sesión');
  return user;
}
