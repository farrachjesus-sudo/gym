import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from './ui';
import { attempt } from './feedback';
import * as api from '../data/api';
import { spacing, type } from '../theme';

const LABEL = { google: 'Continuar con Google', apple: 'Continuar con Apple' } as const;

/** Entrar con Google o Apple. Cada botón aparece solo cuando ese acceso está activado en el servidor. */
export function SocialButtons() {
  const [list, setList] = useState<api.SocialProvider[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; api.socialProviders().then((l) => { if (on) setList(l); }); return () => { on = false; }; }, []);
  if (!list.length) return null;
  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
      {list.map((p) => (
        <Button key={p} variant="outline" icon={p === 'google' ? 'logo-google' : 'logo-apple'} label={LABEL[p]} disabled={busy}
          onPress={async () => { setBusy(true); await attempt(() => api.startSocial(p)); setBusy(false); }} />
      ))}
      <Text style={[type.small, { textAlign: 'center' }]}>o con tu correo</Text>
    </View>
  );
}
