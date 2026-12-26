import React, { useState } from 'react';
import { Text } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Button, Card, Field, Header, Screen } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { colors, spacing, type } from '../../theme';

const APP_URL = 'https://farrachjesus-sudo.github.io/gym/fisio-registro';

export default function Fisioterapia() {
  const me = useMe();
  const db = useDb();
  const physio = db.users.find((u) => u.role === 'physio');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  return (
    <Screen>
      <Header overline="EQUIPO" title="Fisioterapia" />
      <Card><Text style={type.small}>Tus clientes cuentan sus molestias en un chat y el fisioterapeuta les responde con su propia cuenta. Son datos de salud: en la app solo los ven el cliente y el fisioterapeuta, no tu panel.</Text></Card>
      {physio ? (
        <Card highlight>
          <Text style={type.overline}>FISIOTERAPEUTA</Text>
          <Text style={type.title}>{physio.name}</Text>
          <Text style={type.small}>{physio.email}</Text>
          <Button small variant="danger" label="Quitar acceso" style={{ marginTop: spacing.md }} onPress={async () => {
            if (await confirm('Quitar al fisioterapeuta', `${physio.name} ya no podrá entrar. Las conversaciones se guardan para el siguiente fisioterapeuta.`, 'Quitar acceso', true)) await attempt(() => api.removePhysio(me));
          }} />
        </Card>
      ) : (
        <Card highlight>
          <Text style={type.overline}>INVITAR</Text>
          <Text style={[type.small, { marginVertical: spacing.sm }]}>Escribe el correo del fisioterapeuta. No puede ser el tuyo ni el de un cliente.</Text>
          <Field label="Correo del fisioterapeuta" value={email} onChangeText={(v) => { setEmail(v); setCode(''); }} autoCapitalize="none" keyboardType="email-address" />
          <Button label="Generar código" disabled={!email.trim()} onPress={() => attempt(async () => setCode(await api.createPhysioInvite(me, email)))} />
          {code ? (
            <>
              <Text selectable style={{ color: colors.gold, fontSize: 28, fontWeight: '900', textAlign: 'center', marginTop: spacing.lg }}>{code}</Text>
              <Text style={[type.small, { textAlign: 'center' }]}>Sirve 7 días y una sola vez. Envíale también el enlace:</Text>
              <Text selectable style={[type.small, { color: colors.gold, textAlign: 'center' }]}>{APP_URL}</Text>
              <Button small variant="outline" icon="copy-outline" label="Copiar mensaje para enviar" style={{ marginTop: spacing.sm }}
                onPress={() => attempt(() => Clipboard.setStringAsync(`Crea tu cuenta de fisioterapeuta de FARRACH PERFORMANCE en ${APP_URL} con el correo ${email.trim()} y el código ${code}`), 'Copiado')} />
            </>
          ) : null}
        </Card>
      )}
    </Screen>
  );
}
