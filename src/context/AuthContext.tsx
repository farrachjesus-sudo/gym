import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_MUSIC, DEFAULT_PREFERENCES, type Preferences, type User } from '../domain/models';
import * as api from '../data/api';
import { useDb } from '../data/store';
import { AudioEngine } from '../services/audio/AudioEngine';
import { roleAllowed, wrongAppMessage } from '../data/variant';

interface AuthValue {
  ready: boolean;
  /** Mensaje si no se pudo conectar con el servidor al abrir la app (modo en línea). */
  startError: string | null;
  retry: () => void;
  user: User | null;
  prefs: Preferences;
  signIn: (email: string, password: string) => Promise<User>;
  register: (f: api.RegisterInput) => Promise<User>;
  /** Termina la entrada con Google o Apple. */
  socialIn: (code: string) => Promise<User>;
  signOut: () => Promise<void>;
  setUser: (u: User | null) => void;
  updatePrefs: (p: Partial<Preferences>) => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [attemptNo, setAttemptNo] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const db = useDb();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await api.init();
        let u = await api.restoreSession();
        // Una sesión de otro rol (p. ej. el admin en la app de clientes) no se reanuda en esta app.
        if (u && !roleAllowed(u.role)) { await api.logout(); u = null; }
        if (!alive) return;
        setUserId(u?.id ?? null);
        setStartError(null);
        setReady(true);
      } catch (e) {
        if (alive) setStartError(api.errorMessage(e));
      }
    })();
    return () => { alive = false; };
  }, [attemptNo]);
  const retry = useCallback(() => { setStartError(null); setAttemptNo((n) => n + 1); }, []);

  // Modo en línea: si el servidor cierra la sesión (cuenta eliminada, token vencido), se vuelve al inicio.
  useEffect(() => api.onSessionEnded(() => setUserId(null)), []);

  // Siempre la versión más reciente del usuario (p. ej. si el admin lo suspende).
  // Un cliente suspendido pierde la sesión inmediatamente: deja de contar como usuario autenticado.
  const user = useMemo(() => {
    const u = db.users.find((x) => x.id === userId) ?? null;
    if (u && !roleAllowed(u.role)) return null;
    // Pendiente de pago: inicia sesión, pero solo ve la pantalla para pagar la inscripción. Suspendido: fuera.
    return u && u.role === 'client' && u.status === 'suspended' ? null : u;
  }, [db.users, userId]);
  const revoked = userId != null && user == null && db.users.some((x) => x.id === userId && roleAllowed(x.role));
  useEffect(() => { if (revoked) api.logout(); }, [revoked]);

  const prefs = useMemo(() => ({ ...DEFAULT_PREFERENCES, ...(user ? db.preferences[user.id] : undefined) }), [db.preferences, user]);
  // La música que eligió el entrenador (y si está activada) se aplica en cuanto cambia.
  useEffect(() => { AudioEngine.applySettings(db.music ?? DEFAULT_MUSIC, api.resolveMusicSource); }, [db.music]);
  useEffect(() => {
    AudioEngine.setMusicVolume(prefs.musicVolume);
    AudioEngine.setFxVolume(prefs.fxVolume);
  }, [prefs.musicVolume, prefs.fxVolume]);

  const signIn = useCallback(async (email: string, password: string) => {
    const u = await api.login(email, password);
    if (!roleAllowed(u.role)) {
      await api.logout();
      throw new api.AppError(wrongAppMessage(u.role));
    }
    setUserId(u.id);
    return u;
  }, []);
  const socialIn = useCallback(async (code: string) => {
    const u = await api.finishSocial(code);
    if (!roleAllowed(u.role)) { await api.logout(); throw new api.AppError(wrongAppMessage(u.role)); }
    setUserId(u.id);
    return u;
  }, []);
  const register = useCallback(async (f: api.RegisterInput) => {
    const u = await api.registerAccount(f);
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

  const value = useMemo(() => ({ ready, startError, retry, user, prefs, signIn, socialIn, register, signOut, setUser, updatePrefs }),
    [ready, startError, retry, user, prefs, signIn, socialIn, register, signOut, setUser, updatePrefs]);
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
