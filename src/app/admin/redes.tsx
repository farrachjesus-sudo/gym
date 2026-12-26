import React, { useState } from 'react';
import { Linking, Text } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { attempt, notify } from '../../components/feedback';
import { Button, Card, Field, Header, ListRow, Screen, SectionTitle } from '../../components/ui';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { FLOW_PROMPTS, FLOW_URL } from '../../data/flowPrompts';
import { useDb } from '../../data/store';
import { instagramUrl, parseInstagram } from '../../domain/instagram';
import { colors, spacing, type } from '../../theme';

/** Instagram del negocio y textos listos para crear intros y promociones en Google Flow. */
export default function Redes() {
  const me = useMe();
  const saved = useDb().instagram ?? '';
  const [text, setText] = useState<string | null>(null);
  const value = text ?? (saved ? `@${saved}` : '');
  const parsed = value.trim() ? parseInstagram(value) : '';
  return (
    <Screen>
      <Header overline="REDES" title="Instagram y Flow" />
      <Card highlight>
        <Text style={type.overline}>INSTAGRAM</Text>
        <Field label="Tu usuario" value={value} onChangeText={setText} autoCapitalize="none" autoCorrect={false} placeholder="@tu_usuario"
          hint={parsed == null ? 'Usa solo letras, números, punto y guion bajo.' : 'Tus clientes verán un botón a tu perfil en la app y la web.'} />
        <Button small label="Guardar" disabled={parsed == null || parsed === saved} onPress={async () => { if (await attempt(() => api.setInstagram(me, value), 'Instagram guardado')) setText(null); }} />
        {saved ? <Button small variant="outline" icon="logo-instagram" label="Ver mis videos" style={{ marginTop: spacing.sm }} onPress={() => Linking.openURL(instagramUrl(saved))} /> : null}
      </Card>
      <ListRow icon="share-social-outline" title="Publicar un video de técnica" subtitle="Elige un ejercicio con video aprobado y toca Publicar en Instagram." subtitleLines={2} onPress={() => router.push('/admin/videos')} />

      <SectionTitle overline="GOOGLE FLOW" title="Intros y promociones" />
      <Text style={[type.small, { marginBottom: spacing.md }]}>Copia un texto, pégalo en Flow en formato vertical 9:16 y descarga el resultado. Flow no se usa para demostrar ejercicios: la técnica la grabas tú.</Text>
      <Button icon="open-outline" label="Abrir Google Flow" style={{ marginBottom: spacing.md }} onPress={() => Linking.openURL(FLOW_URL)} />
      {FLOW_PROMPTS.map((p) => (
        <Card key={p.title}>
          <Text style={type.subtitle}>{p.title}</Text>
          <Text style={[type.small, { color: colors.gold }]}>{p.use}</Text>
          <Text style={[type.small, { marginVertical: spacing.sm }]} numberOfLines={3}>{p.prompt}</Text>
          <Button small variant="outline" icon="copy-outline" label="Copiar texto" onPress={async () => { await Clipboard.setStringAsync(p.prompt); notify('Texto copiado', 'Pégalo en Google Flow.'); }} />
        </Card>
      ))}
    </Screen>
  );
}
