import React, { useState } from 'react';
import { Platform, Text } from 'react-native';
import { Redirect, router } from 'expo-router';
import { ConsentCheck } from '../components/ConsentCheck';
import { Button, Card, Field, Header, Screen } from '../components/ui';
import { attempt } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { usernameHelp } from '../domain/rules';
import { type } from '../theme';

/** Falta el nombre de usuario (clientes anteriores y cuentas de Google o Apple). Se hace una sola vez. */
export default function CompletarCuenta() {
  const { user, signOut } = useAuth();
  const [f, setF] = useState({ username: '', fullName: user?.name === 'Cliente nuevo' ? '' : user?.name ?? '', consent: false });
  const [busy, setBusy] = useState(false);
  if (!user) return <Redirect href="/welcome" />;
  if (!user.incomplete) return <Redirect href="/" />;
  const askConsent = !user.profile?.consentGiven;
  return (
    <Screen>
      <Header overline="UN ÚLTIMO PASO" title="Elige tu usuario" back={false} />
      <Card><Text style={type.small}>Entraste como {user.email}. Tu nombre de usuario es único: ningún otro cliente puede tener el mismo, y también sirve para ingresar.</Text></Card>
      <Field label="Nombre de usuario" value={f.username} onChangeText={(v) => setF({ ...f, username: v })} autoCapitalize="none" autoCorrect={false} placeholder={Platform.OS === 'web' ? 'ana123' : 'ana.rojas'} hint={usernameHelp(Platform.OS === 'web')} />
      <Field label="Nombre completo" value={f.fullName} onChangeText={(v) => setF({ ...f, fullName: v })} autoComplete="name" />
      {askConsent ? (
        <ConsentCheck privacy checked={f.consent} onChange={(v) => setF({ ...f, consent: v })}>
          Acepto que FARRACH PERFORMANCE guarde mi nombre y mi correo para mi cuenta y mi entrenamiento, según su política de privacidad (Ley N.º 8968 de Costa Rica).
        </ConsentCheck>
      ) : null}
      <Button label="Guardar y continuar" loading={busy} disabled={busy} onPress={async () => {
        setBusy(true);
        const ok = await attempt(() => api.completeAccount(f));
        setBusy(false);
        if (ok) router.replace('/');
      }} />
      <Button variant="ghost" label="No soy yo · Usar otra cuenta" onPress={async () => { await signOut(); router.replace('/login'); }} />
    </Screen>
  );
}
