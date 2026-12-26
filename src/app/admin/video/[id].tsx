import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { attempt, confirm, notify } from '../../../components/feedback';
import { TechniquePlayer } from '../../../components/live/TechniquePlayer';
import { Badge, Button, Card, Empty, Field, Header, Screen, SectionTitle, ToggleRow } from '../../../components/ui';
import { useMe } from '../../../context/AuthContext';
import * as api from '../../../data/api';
import { styleNotes } from '../../../data/boxingStyle';
import { useDb } from '../../../data/store';
import type { ExerciseVideo } from '../../../domain/models';
import { checkVideo, missingCriteria, VIDEO_CRITERIA, VIDEO_STATUS_LABEL, type VideoChecklist } from '../../../domain/videos';
import { canConvert, convertVideo } from '../../../services/convertVideo';
import { shareVideo } from '../../../services/shareVideo';
import { colors, radius, spacing, type } from '../../../theme';
import { fmtDateTime } from '../../../utils/dates';

/** Subir, revisar, aprobar y publicar el video oficial de un ejercicio. */
export default function VideoDeEjercicio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const db = useDb();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('');
  const e = db.exercises.find((x) => x.id === id);
  if (!e) return <Screen><Header title="Video" /><Empty title="Ejercicio no encontrado" /></Screen>;
  const videos = (db.exerciseVideos ?? []).filter((v) => v.exerciseId === id);

  const upload = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: false });
    const a = r.canceled ? undefined : r.assets[0];
    if (!a) return;
    const pick = { uri: a.uri, width: a.width, height: a.height, durationSec: Platform.OS === 'web' ? a.duration ?? 0 : (a.duration ?? 0) / 1000, // la web da segundos; el teléfono, milisegundos
      mimeType: a.mimeType ?? (/\.mp4$/i.test(a.fileName ?? a.uri) ? 'video/mp4' : null), size: a.fileSize, file: a.file };
    // En Android la app convierte el video, así que aquí no importan el peso ni el formato original.
    const { errors, warnings } = checkVideo(canConvert ? { ...pick, mimeType: null } : { ...pick, sizeBytes: pick.size });
    if (errors.length) { notify('Este video no cumple el estándar', errors.join('\n')); return; }
    if (warnings.length && !(await confirm('Antes de subirlo', warnings.join('\n'), 'Subir igual'))) return;
    setBusy(true);
    await attempt(async () => {
      let ready: api.VideoPick = pick;
      if (canConvert) {
        setStep('Preparando el video… no cierres la app');
        try { ready = await convertVideo(pick); } catch (err) {
          // Si el teléfono no puede convertirlo, se usa el original cuando ya cumple.
          const { errors: e2 } = checkVideo({ ...pick, sizeBytes: pick.size });
          if (e2.length) throw new api.AppError(`Tu teléfono no pudo preparar el video. ${e2.join(' ')}`);
          console.warn('Conversión de video', err);
        }
      }
      setStep('Subiendo el video…');
      await api.uploadExerciseVideo(me, id, ready);
    }, 'Video subido. Revísalo y apruébalo para poder publicarlo.');
    setStep('');
    setBusy(false);
  };

  return (
    <Screen>
      <Header overline="VIDEO OFICIAL" title={e.name} />
      <Button icon="cloud-upload-outline" label={videos.length ? 'Subir versión nueva' : 'Subir video'} loading={busy} disabled={busy} onPress={upload} />
      {step ? <Text style={[type.small, { color: colors.gold, marginTop: spacing.sm }]}>{step}</Text> : null}
      <Text style={[type.small, { marginVertical: spacing.md }]}>Video vertical de 1080 × 1920 o más, de 20 a 60 segundos. La app reduce el peso antes de subirlo. Solo producciones propias de Farrach Performance.</Text>
      {e.area === 'boxeo' ? (
        <Card>
          <Text style={type.overline}>ESTILO DE REFERENCIA</Text>
          {styleNotes(e.id).map((n) => <Text key={n} style={[type.small, { marginTop: 6 }]}>• {n}</Text>)}
          <Text style={[type.small, { marginTop: spacing.sm, color: colors.gold }]}>Enseña los principios, sin usar imágenes ni nombres de los boxeadores en el video.</Text>
        </Card>
      ) : null}
      {videos.length ? videos.map((v, i) => <VideoCard key={v.id} v={v} open={i === 0} />) : <Empty icon="videocam-outline" title="Sin video" text="Tus clientes ven las instrucciones escritas hasta que publiques el video." />}
    </Screen>
  );
}

const TONE = { revision: 'warning', aprobado: 'gold', publicado: 'success', retirado: 'muted' } as const;

function VideoCard({ v, open }: { v: ExerciseVideo; open: boolean }) {
  const me = useMe();
  const [show, setShow] = useState(open && v.status === 'revision');
  const [list, setList] = useState<VideoChecklist>({});
  const [who, setWho] = useState('');
  const [notes, setNotes] = useState('');
  const missing = missingCriteria(list).length;
  return (
    <Card highlight={v.status === 'publicado'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={[type.subtitle, { flex: 1 }]}>Versión {v.version}</Text>
        <Badge label={VIDEO_STATUS_LABEL[v.status]} tone={TONE[v.status]} />
      </View>
      <Text style={[type.small, { color: colors.gold }]}>{v.code}</Text>
      <Text style={type.small}>{v.width} × {v.height} · {Math.round(v.durationSec)} s · {(v.sizeBytes / 1048576).toFixed(1)} MB · subido {fmtDateTime(v.createdAt)}</Text>
      {v.approvedAt ? <Text style={type.small}>Técnica validada por {v.validatedBy} · {fmtDateTime(v.approvedAt)}{v.notes ? `\n${v.notes}` : ''}</Text> : null}
      {show ? (
        <View style={{ alignSelf: 'center', width: '70%', maxWidth: 300, aspectRatio: 9 / 16, borderRadius: radius.lg, overflow: 'hidden', marginVertical: spacing.md }}>
          <TechniquePlayer video={v} />
        </View>
      ) : <Button small variant="ghost" icon="play" label="Ver video" onPress={() => setShow(true)} />}
      {v.status === 'revision' ? (
        <>
          <SectionTitle overline="REVISIÓN" title="Criterios para publicar" />
          {VIDEO_CRITERIA.map((c) => <ToggleRow key={c.key} label={c.label} hint={c.hint} value={list[c.key] === true} onChange={(on) => setList((x) => ({ ...x, [c.key]: on }))} />)}
          <Text style={[type.small, { marginVertical: spacing.sm }]}>✓ Reproducción sin afectar los cronómetros: lo garantiza la app para todos los videos.</Text>
          <Field label="Técnica validada por" value={who} onChangeText={setWho} placeholder="Nombre de la persona que revisó el movimiento" />
          <Field label="Notas (opcional)" value={notes} onChangeText={setNotes} multiline />
          <Button icon="checkmark-circle-outline" label={missing ? `Faltan ${missing} criterios` : 'Aprobar video'} disabled={missing > 0 || who.trim().length < 3}
            onPress={() => attempt(() => api.approveExerciseVideo(me, v.id, list, who, notes), 'Video aprobado. Ya puedes publicarlo.')} />
        </>
      ) : null}
      {v.status !== 'revision' ? <ShareButton v={v} /> : null}
      {v.status === 'aprobado' || v.status === 'retirado' ? (
        <Button icon="globe-outline" label="Publicar" style={{ marginTop: spacing.sm }} onPress={() => attempt(() => api.setExerciseVideoLive(me, v.id, true), 'Publicado. Tus clientes ya lo ven en Android y iPhone.')} />
      ) : null}
      {v.status === 'publicado' ? (
        <Button variant="outline" label="Retirar" style={{ marginTop: spacing.sm }} onPress={async () => { if (await confirm('Retirar video', 'Tus clientes dejarán de verlo. Podrás publicarlo de nuevo.', 'Retirar')) attempt(() => api.setExerciseVideoLive(me, v.id, false)); }} />
      ) : (
        <Button small variant="danger" label="Borrar versión" style={{ marginTop: spacing.sm }} onPress={async () => { if (await confirm('Borrar video', 'Se borra el archivo. No se puede deshacer.', 'Borrar', true)) attempt(() => api.deleteExerciseVideo(me, v.id)); }} />
      )}
    </Card>
  );
}

/** Descarga el video aprobado y abre el menú de compartir: el entrenador elige Instagram y publica. */
function ShareButton({ v }: { v: ExerciseVideo }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="outline" icon="logo-instagram" label="Publicar en Instagram" loading={busy} disabled={busy} style={{ marginTop: spacing.sm }}
      onPress={async () => { setBusy(true); await attempt(async () => shareVideo(await api.exerciseVideoUrl(v.path), v.code)); setBusy(false); }} />
  );
}
