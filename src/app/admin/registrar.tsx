import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Field, Header, Screen, Segmented, ToggleRow } from '../../components/ui';
import { attempt } from '../../components/feedback';
import { useMe } from '../../context/AuthContext';
import * as api from '../../data/api';
import type { Modality } from '../../domain/models';
import { spacing, type } from '../../theme';

export default function Registrar() {
  const me = useMe();
  const [f, setF] = useState<api.EnrollmentForm>({ fullName: '', email: '', phone: '', goal: '', experience: 'Principiante', modality: 'personal', relevantInfo: '', consentGiven: false });
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    let id = '';
    const ok = await attempt(async () => { id = (await api.adminRegisterClient(me, f)).id; });
    setBusy(false);
    if (ok) router.replace(`/admin/inscripcion/${id}`);
  };
  return (
    <Screen>
      <Header overline="NUEVO CLIENTE" title="Registrar cliente" />
      <Text style={[type.small, { marginBottom: spacing.md }]}>Se crea la inscripción en estado “Pendiente de pago”. Registra y confirma el pago para activar la cuenta.</Text>
      <Field label="Nombre completo" value={f.fullName} onChangeText={(v) => setF({ ...f, fullName: v })} />
      <Field label="Correo" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Teléfono" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" />
      <Field label="Objetivo deportivo" value={f.goal} onChangeText={(v) => setF({ ...f, goal: v })} multiline />
      <Segmented label="Experiencia" value={f.experience} onChange={(v) => setF({ ...f, experience: v })} options={['Ninguna', 'Principiante', 'Intermedia', 'Avanzada'].map((v) => ({ value: v, label: v }))} />
      <Segmented<Modality> label="Modalidad" value={f.modality} onChange={(v) => setF({ ...f, modality: v })} options={[{ value: 'personal', label: 'Personal 1:1' }, { value: 'grupo', label: 'Grupo (máx. 6)' }]} />
      <Field label="Información relevante" value={f.relevantInfo} onChangeText={(v) => setF({ ...f, relevantInfo: v })} multiline />
      <ToggleRow label="El cliente dio su consentimiento" hint="Obligatorio para guardar información de salud o personal" value={f.consentGiven} onChange={(v) => setF({ ...f, consentGiven: v })} />
      <Button label="Registrar" loading={busy} onPress={submit} style={{ marginTop: spacing.md }} />
    </Screen>
  );
}
