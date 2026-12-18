import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';
import { router } from 'expo-router';
import { Button, Card, Field, Header, Screen, SectionTitle, ToggleRow } from '../../components/ui';
import { attempt, confirm } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import { useDb } from '../../data/store';
import { AMBIENCES, DEFAULT_MUSIC, type Ambience, type MusicSettings } from '../../domain/models';
import { AudioEngine } from '../../services/audio/AudioEngine';
import { TRACKS } from '../../services/audio/tracks';
import { colors, spacing, type } from '../../theme';

const canUpload = !(Platform.OS === 'web' && api.MODE === 'local');

/** Botón para escuchar una pista antes de guardarla (no usa el reproductor de los clientes). */
function Preview({ source }: { source: AudioSource }) {
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  useEffect(() => () => { try { player.pause(); } catch { /* ya liberado */ } }, [player]);
  return (
    <Button small variant="ghost" icon={status.playing ? 'pause' : 'play'} label={status.playing ? 'Pausar' : 'Escuchar'}
      onPress={() => {
        if (status.playing) { player.pause(); return; }
        AudioEngine.pauseMusic();
        if (status.didJustFinish || (status.duration && status.currentTime >= status.duration - 0.2)) player.seekTo(0);
        player.play();
      }} />
  );
}

/** Música de la app de los clientes: la elige el entrenador. */
export default function MusicaAdmin() {
  const me = useMe();
  const db = useDb();
  const saved = db.music ?? DEFAULT_MUSIC;
  const [draft, setDraft] = useState<MusicSettings | null>(null);
  const [linkFor, setLinkFor] = useState<Ambience | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<Ambience | null>(null);
  const m = draft ?? saved;
  const dirty = draft != null && JSON.stringify(draft) !== JSON.stringify(saved);

  const setTrack = (a: Ambience, source: string, title: string) =>
    setDraft({ ...m, tracks: { ...m.tracks, [a]: { source, title } } });

  const pick = async (a: Ambience) => {
    const res = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return;
    const f = res.assets[0];
    setBusy(a);
    let source = '';
    const ok = await attempt(async () => {
      source = await api.uploadMusicFile(me, a, { uri: f.uri, name: f.name, mimeType: f.mimeType, size: f.size, file: f.file });
    });
    setBusy(null);
    if (ok) setTrack(a, source, f.name.replace(/\.[^.]+$/, '').slice(0, 80));
  };

  return (
    <Screen>
      <Header overline="IDENTIDAD SONORA" title="Música de la app" />
      <Card highlight>
        <ToggleRow label="Música en la app de los clientes" hint="Si la desactivas, no suena música; los avisos del cronómetro siguen sonando."
          value={m.enabled} onChange={(v) => setDraft({ ...m, enabled: v })} />
        <Text style={[type.small, { marginTop: spacing.sm }]}>
          Para cada ambiente puedes dejar la pista original de FARRACH PERFORMANCE o poner la tuya. Cada cliente sigue eligiendo su volumen.
        </Text>
      </Card>

      {AMBIENCES.map((a) => {
        const t = m.tracks[a];
        const uri = t.source ? api.resolveMusicSource(t.source) : null;
        const src: AudioSource = uri ? { uri } : TRACKS[a].source;
        return (
          <Card key={a}>
            <Text style={type.overline}>{TRACKS[a].title}</Text>
            <Text style={[type.subtitle, { marginTop: 4 }]}>{t.source ? (t.title || 'Pista propia') : 'Pista original'}</Text>
            <Text style={type.small}>{t.source ? (t.source.startsWith('https://') ? 'Desde un enlace' : 'Archivo subido') : `${TRACKS[a].subtitle} · ${TRACKS[a].bpm} BPM`}</Text>
            {t.source ? <View style={{ marginTop: spacing.sm }} />: null}
            {t.source ? <Field label="Nombre que verán los clientes" value={t.title} onChangeText={(v) => setTrack(a, t.source, v)} /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: spacing.sm }}>
              <Preview key={uri ?? 'original'} source={src} />
              {canUpload ? <Button small variant="outline" icon="cloud-upload-outline" label={busy === a ? 'Subiendo…' : 'Subir audio'} loading={busy === a} disabled={busy != null} onPress={() => pick(a)} /> : null}
              <Button small variant="ghost" icon="link-outline" label="Usar enlace" onPress={() => { setLinkFor(a); setLink(t.source.startsWith('https://') ? t.source : ''); }} />
              {t.source ? <Button small variant="ghost" label="Volver a la original" onPress={() => setTrack(a, '', '')} /> : null}
            </View>
            {linkFor === a ? (
              <View style={{ marginTop: spacing.sm }}>
                <Field label="Enlace del audio (https://… .mp3 o .m4a)" autoCapitalize="none" autoCorrect={false} keyboardType="url" value={link} onChangeText={setLink}
                  hint="Debe ser un enlace directo al archivo de audio." />
                <Button small label="Usar este enlace" onPress={() => { if (link.trim()) setTrack(a, link.trim(), t.title || 'Pista propia'); setLinkFor(null); }} />
              </View>
            ) : null}
          </Card>
        );
      })}

      {dirty ? (
        <>
          <Button icon="save-outline" label="Guardar música" onPress={async () => { if (await attempt(() => api.setMusicSettings(me, m), 'Música guardada: los clientes ya la escuchan')) setDraft(null); }} />
          <Button variant="ghost" label="Descartar cambios" onPress={async () => { if (await confirm('Descartar', '¿Descartar los cambios sin guardar?', 'Descartar', true)) setDraft(null); }} />
        </>
      ) : null}

      <SectionTitle overline="DERECHOS" title="Usa solo música autorizada" />
      <Card>
        <Text style={type.small}>
          Sube solo música propia o con licencia para uso comercial en una app (no canciones comerciales sin licencia).
          Formatos: .mp3, .m4a, .aac, .ogg o .wav, hasta 25 MB. Recomendado: .mp3 o .m4a. Guía para encargar pistas: docs/MUSICA.md.
        </Text>
        {!canUpload ? <Text style={[type.small, { color: colors.gold, marginTop: spacing.sm }]}>En la versión web sin servidor solo puedes usar enlaces. Desde el teléfono puedes subir archivos.</Text> : null}
      </Card>
      <Button variant="outline" icon="musical-notes-outline" label="Abrir el reproductor" onPress={() => router.push('/musica')} />
    </Screen>
  );
}
