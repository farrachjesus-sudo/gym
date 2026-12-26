import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Field, Header, Screen } from '../components/ui';
import { confirm, notify } from '../components/feedback';
import { withRole } from '../components/guards';
import { useAuth, useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { spacing, type } from '../theme';

/** Eliminación de la cuenta desde la app (requisito de Google Play). */
function EliminarCuenta() {
  const me = useMe();
  const { signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const isAdmin = me.role === 'admin';
  const [noPassword, setNoPassword] = useState(false);
  useEffect(() => { let on = true; api.hasPassword().then((v) => { if (on) setNoPassword(!v); }); return () => { on = false; }; }, []);

  const run = async () => {
    const ok = await confirm(
      'Eliminar cuenta',
      isAdmin ? (api.MODE === 'remote'
        ? 'Se borrarán TODOS los datos del negocio en el servidor y las cuentas de todos los clientes: pagos, rutinas y reservas. No se puede deshacer.'
        : 'Se borrarán TODOS los datos de la app en este dispositivo: clientes, pagos, rutinas y reservas. No se puede deshacer.')
        : 'Se borrarán tu perfil, tus entrenamientos, medidas, reservas y mensajes. No se puede deshacer.',
      'Eliminar', true);
    if (!ok) return;
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    try {
      await api.deleteMyAccount(me, password);
      await signOut();
      notify('Cuenta eliminada', 'Tus datos fueron eliminados.');
      router.replace('/');
    } catch (e) {
      notify('No se pudo eliminar', api.errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header overline="PRIVACIDAD" title="Eliminar mi cuenta" />
      <Card>
        <Text style={type.body}>
          {isAdmin
            ? (api.MODE === 'remote'
              ? 'Como administrador principal, eliminar tu cuenta borra todos los datos de FARRACH PERFORMANCE en el servidor y las cuentas de todos tus clientes. Exporta una copia de seguridad antes si la necesitas.'
              : 'Como administrador principal, eliminar tu cuenta borra todos los datos de FARRACH PERFORMANCE guardados en este dispositivo. Exporta una copia de seguridad antes si la necesitas.')
            : 'Se eliminarán tu perfil, objetivo e información de salud, tus entrenamientos, medidas, reservas, mensajes y preferencias.'}
        </Text>
        {!isAdmin ? (
          <Text style={[type.small, { marginTop: spacing.sm }]}>
            Por obligaciones contables se conservan, sin tu nombre ni datos de contacto, el importe y la fecha de los pagos realizados.
          </Text>
        ) : null}
      </Card>
      <Field label={noPassword ? 'Escribe ELIMINAR para confirmar' : 'Confirma con tu contraseña'} value={password} onChangeText={setPassword} secureTextEntry={!noPassword} autoCapitalize={noPassword ? 'characters' : 'none'} />
      <Button variant="danger" icon="trash-outline" label="Eliminar definitivamente" loading={busy} disabled={!password} onPress={run} />
    </Screen>
  );
}
export default withRole('any', EliminarCuenta, true);
