import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ConsentCheck } from '../components/ConsentCheck';
import { withRole } from '../components/guards';
import { attempt, confirm } from '../components/feedback';
import { PhysioThread, usePhysioChat } from '../components/PhysioThread';
import { Button, Card, Chip, Empty, Field, Header, Screen } from '../components/ui';
import { useMe } from '../context/AuthContext';
import * as api from '../data/api';
import { advice, ADVICE_TEXT, EMERGENCY, EMPTY_INTAKE, intakeText, RED_FLAGS, SINCE, ZONES, type Intake } from '../domain/physio';
import { colors, radius, spacing, type } from '../theme';

function Bot({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm }}>
      <Ionicons name="medkit" size={22} color={colors.gold} style={{ marginTop: 10 }} />
      <Text style={[type.body, { flex: 1, backgroundColor: colors.graphite, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md }]}>{children}</Text>
    </View>
  );
}
const Wrap = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, marginLeft: 30 }}>{children}</View>;

/** Chatbot: pregunta paso a paso y envía el resumen. No da diagnósticos. */
function IntakeBot({ onSent, onCancel }: { onSent: () => Promise<void>; onCancel?: () => void }) {
  const [i, setI] = useState<Intake>(EMPTY_INTAKE);
  const [flagsDone, setFlagsDone] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const level = advice(i);
  const ready = !!i.zone && !!i.since && i.level != null && flagsDone;
  return (
    <Screen>
      <Header overline="FISIOTERAPIA" title="¿Qué te molesta?" />
      <Card><Text style={type.small}>{EMERGENCY} Este chat no reemplaza una consulta médica.</Text></Card>
      <Bot>Hola, soy el asistente de fisioterapia. Te hago unas preguntas y le paso tus respuestas al fisioterapeuta. ¿Dónde te duele?</Bot>
      <Wrap>{ZONES.map((z) => <Chip key={z} label={z} active={i.zone === z} onPress={() => setI({ ...i, zone: z })} />)}</Wrap>
      {i.zone ? <><Bot>¿Desde cuándo?</Bot><Wrap>{SINCE.map((s) => <Chip key={s} label={s} active={i.since === s} onPress={() => setI({ ...i, since: s })} />)}</Wrap></> : null}
      {i.since ? <><Bot>¿Cuánto te duele, de 0 (nada) a 10 (lo peor)?</Bot><Wrap>{Array.from({ length: 11 }, (_, n) => <Chip key={n} label={String(n)} active={i.level === n} onPress={() => setI({ ...i, level: n })} />)}</Wrap></> : null}
      {i.level != null ? (
        <>
          <Bot>¿Tienes alguna de estas señales? Marca todas las que tengas.</Bot>
          <Wrap>
            {RED_FLAGS.map((f) => <Chip key={f} label={f} active={i.flags.includes(f)} onPress={() => { setFlagsDone(true); setI({ ...i, flags: i.flags.includes(f) ? i.flags.filter((x) => x !== f) : [...i.flags, f] }); }} />)}
            <Chip label="Ninguna" active={flagsDone && !i.flags.length} onPress={() => { setFlagsDone(true); setI({ ...i, flags: [] }); }} />
          </Wrap>
        </>
      ) : null}
      {ready ? (
        <>
          <Bot>{ADVICE_TEXT[level]}</Bot>
          <View style={{ height: spacing.md }} />
          <Field label="¿Algo más que deba saber? (opcional)" value={i.note} onChangeText={(note) => setI({ ...i, note })} multiline maxLength={1000} placeholder="Ej.: me duele al subir el brazo" />
          <ConsentCheck privacy checked={consent} onChange={setConsent}>
            Acepto compartir esta información de salud con el fisioterapeuta de FARRACH PERFORMANCE. Mi entrenador no la ve en su panel, y puedo borrarla cuando quiera.
          </ConsentCheck>
          <Button icon="send" label="Enviar al fisioterapeuta" loading={busy} disabled={!consent || busy} onPress={async () => {
            setBusy(true);
            await attempt(async () => { await api.physioSend(intakeText(i), undefined, true); await onSent(); }, 'Enviado. Te responderá en este mismo chat.');
            setBusy(false);
          }} />
        </>
      ) : null}
      {onCancel ? <Button variant="ghost" label="Volver a la conversación" onPress={onCancel} /> : null}
    </Screen>
  );
}

function Fisioterapia() {
  const me = useMe();
  const { msgs, reload } = usePhysioChat(me.id, 'client');
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [again, setAgain] = useState(false);
  useEffect(() => { let on = true; api.physioName().then((n) => { if (on) setName(n); }); return () => { on = false; }; }, []);
  if (name === undefined || msgs === null) return <Screen><Header overline="FISIOTERAPIA" title="Fisioterapia" /><Text style={type.small}>Cargando…</Text></Screen>;
  if (!name && !msgs.length) {
    return (
      <Screen>
        <Header overline="FISIOTERAPIA" title="Fisioterapia" />
        <Card><Empty icon="medkit-outline" title="Disponible pronto" text="Tu entrenador todavía no ha agregado al fisioterapeuta. Mientras tanto, no entrenes con dolor y cuéntale a tu entrenador." /></Card>
        <Card highlight><Text style={type.body}>{EMERGENCY}</Text></Card>
      </Screen>
    );
  }
  if (name && (!msgs.length || again)) return <IntakeBot onSent={async () => { await reload(); setAgain(false); }} onCancel={again ? () => setAgain(false) : undefined} />;
  return (
    <PhysioThread side="client" msgs={msgs} reload={reload} header={<Header overline="FISIOTERAPIA" title={name ?? 'Fisioterapia'} />} footer={(
      <View style={{ marginTop: spacing.md }}>
        <Text style={[type.small, { textAlign: 'center' }]}>{EMERGENCY}</Text>
        {name ? <Button small variant="ghost" label="Contar otra molestia" onPress={() => setAgain(true)} /> : null}
        <Button small variant="ghost" label="Borrar mi conversación" onPress={async () => {
          if (await confirm('Borrar conversación', 'Se borra para ti y para el fisioterapeuta. No se puede deshacer.', 'Borrar', true)) await attempt(async () => { await api.physioDeleteChat(); await reload(); });
        }} />
      </View>
    )} />
  );
}
export default withRole('client', Fisioterapia);
