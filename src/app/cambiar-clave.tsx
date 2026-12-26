import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Button, Card, Field, Header, Screen } from '../components/ui';
import { attempt } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import * as api from '../data/api';
import { spacing, type } from '../theme';

export default function CambiarClave() {
  const { user } = useAuth();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [noPassword, setNoPassword] = useState(false);
  useEffect(() => { let on = true; api.hasPassword().then((v) => { if (on) setNoPassword(!v); }); return () => { on = false; }; }, []);
  if (!user) return <Redirect href="/welcome" />;

  const submit = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    const ok = await attempt(async () => {
      if (f.next !== f.confirm) throw new api.AppError('Las contraseñas nuevas no coinciden.');
      await api.changePassword(user, f.current, f.next);
    }, 'Contraseña actualizada');
    setBusy(false);
    if (ok) router.replace('/');
  };

  if (noPassword) {
    return (
      <Screen>
        <Header overline="SEGURIDAD" title="Tu cuenta" />
        <Card><Text style={type.body}>Entras con Google o Apple, así que no tienes una contraseña que cambiar aquí. Tu acceso lo proteges en esa cuenta.</Text></Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header overline="SEGURIDAD" title="Cambiar contraseña" back={!user.mustChangePassword} />
      {user.mustChangePassword ? (
        <Card highlight><Text style={type.small}>Por seguridad, cambia la contraseña temporal que te entregó tu entrenador antes de continuar.</Text></Card>
      ) : null}
      <Field label="Contraseña actual" value={f.current} onChangeText={(v) => setF({ ...f, current: v })} secureTextEntry />
      <Field label="Nueva contraseña" value={f.next} onChangeText={(v) => setF({ ...f, next: v })} secureTextEntry hint="Mínimo 10 caracteres, con letras y números." />
      <Field label="Confirmar nueva contraseña" value={f.confirm} onChangeText={(v) => setF({ ...f, confirm: v })} secureTextEntry />
      <Button label="Guardar" loading={busy} onPress={submit} style={{ marginTop: spacing.sm }} />
    </Screen>
  );
}
