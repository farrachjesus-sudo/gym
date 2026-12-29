import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Logo, Wordmark } from '../components/brand';
import { Button, Card, Field, Header, Screen, Segmented } from '../components/ui';
import { SocialButtons } from '../components/SocialButtons';
import { notify } from '../components/feedback';
import { useAuth } from '../context/AuthContext';
import { errorMessage, signupExtras } from '../data/api';
import { ENROLLMENT_FEE_CRC, formatCRC } from '../domain/money';
import { colors, spacing, type } from '../theme';

const WEB = Platform.OS === 'web';
const CONDITIONS = ['Principiante', 'Intermedio', 'Avanzado'].map((c) => ({ value: c, label: c }));
const PERSON = { username: '', condition: '', injuries: '' };

function Condition({ p, onChange }: { p: typeof PERSON; onChange: (x: Partial<typeof PERSON>) => void }) {
  return (
    <>
      <Segmented label="Condición física" value={p.condition} onChange={(v) => onChange({ condition: v })} options={CONDITIONS} />
      <Field label="Lesiones o enfermedades (opcional)" value={p.injuries} onChangeText={(v) => onChange({ injuries: v })} maxLength={300} placeholder="Ej.: dolor de rodilla" hint="Para adaptar el entrenamiento. Solo lo ve tu entrenador." />
    </>
  );
}

/** Crear cuenta. En la web: usuario, contraseña y condición física, para 1 o 2 personas; en Android también nombre completo y correo. Se entra al pagar. */
export default function Registro() {
  const { register } = useAuth();
  const [f, setF] = useState({ username: '', fullName: '', email: '', password: '', confirm: '', consent: false });
  const [busy, setBusy] = useState(false);
  // Web: hasta 2 personas que entrenan juntas. Solo se pide si el servidor ya lo guarda.
  const [extras, setExtras] = useState(false);
  const [count, setCount] = useState<'1' | '2'>('1');
  const [people, setPeople] = useState([PERSON, PERSON]);
  const setPerson = (i: number, patch: Partial<typeof PERSON>) => setPeople((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  useEffect(() => { if (WEB) signupExtras().then(setExtras); }, []);
  const two = extras && count === '2';
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    if (!WEB && f.password !== f.confirm) { notify('Revisa tu contraseña', 'Las contraseñas no coinciden.'); return; }
    setBusy(true);
    try {
      await register({ username: f.username, fullName: f.fullName, email: f.email, password: f.password, consent: f.consent, extras: extras ? { people: people.slice(0, two ? 2 : 1) } : undefined });
      router.replace('/completar-pago');
    } catch (e) {
      notify('No se pudo crear tu cuenta', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header overline={`${formatCRC(ENROLLMENT_FEE_CRC)} AL MES`} title="Crea tu cuenta" />
      <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg }}>
        <Logo size={132} />
        <Wordmark compact />
      </View>
      <SocialButtons />
      {!WEB ? <Field label="Nombre completo" value={f.fullName} onChangeText={(v) => set('fullName', v)} autoComplete="name" textContentType="name" placeholder="Nombre y apellido" /> : null}
      {extras ? <Segmented<'1' | '2'> label="¿Cuántas personas entrenan?" value={count} onChange={setCount} options={[{ value: '1', label: '1 persona' }, { value: '2', label: '2 personas' }]} /> : null}
      {two ? <Text style={[type.small, { marginBottom: spacing.md }]}>Máximo 2 personas por cuenta. Entrenan juntas, usan la misma contraseña y en el ranking salen los dos usuarios.</Text> : null}
      {two ? <Text style={[type.overline, { marginBottom: spacing.sm }]}>PERSONA 1</Text> : null}
      <Field label="Nombre de usuario" value={f.username} onChangeText={(v) => set('username', v)} autoCapitalize="none" autoCorrect={false} placeholder={WEB ? 'ana123' : 'ana.rojas'} hint={`${WEB ? 'Con letras y al menos un número.' : 'Letras sin tilde, números, punto o guion bajo.'} Es solo tuyo: nadie más puede tener el mismo.`} />
      {extras ? <Condition p={people[0]} onChange={(x) => setPerson(0, x)} /> : null}
      {two ? (
        <>
          <Text style={[type.overline, { marginBottom: spacing.sm }]}>PERSONA 2</Text>
          <Field label="Usuario de la segunda persona" value={people[1].username} onChangeText={(v) => setPerson(1, { username: v })} autoCapitalize="none" autoCorrect={false} placeholder="luis45" />
          <Condition p={people[1]} onChange={(x) => setPerson(1, x)} />
        </>
      ) : null}
      {!WEB ? <Field label="Correo electrónico" value={f.email} onChangeText={(v) => set('email', v)} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" /> : null}
      <Field label="Contraseña" value={f.password} onChangeText={(v) => set('password', v)} secureTextEntry reveal={WEB} autoComplete="new-password" textContentType="newPassword" hint={`Mínimo 10 caracteres, con letras y números.${WEB ? ' Guárdala bien: si la olvidas, solo tu entrenador puede darte un código para cambiarla.' : ''}`} />
      {!WEB ? <Field label="Confirmar contraseña" value={f.confirm} onChangeText={(v) => set('confirm', v)} secureTextEntry autoComplete="new-password" textContentType="newPassword" /> : null}
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: f.consent }} onPress={() => set('consent', !f.consent)}
        style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginBottom: spacing.md }}>
        <Ionicons name={f.consent ? 'checkbox' : 'square-outline'} size={22} color={colors.gold} />
        <Text style={[type.small, { flex: 1 }]}>
          Acepto que FARRACH PERFORMANCE guarde {WEB ? `mi usuario${extras ? ', mi condición física, las lesiones que indique' : ''} y mis datos de entrenamiento${two ? ', y los de la segunda persona, que también está de acuerdo' : ''}` : 'mi nombre y mi correo para mi cuenta y mi entrenamiento'}, según su política de
          privacidad (Ley N.º 8968 de Costa Rica). Puedo pedir que se modifiquen o eliminen en cualquier momento.
        </Text>
      </Pressable>
      <Button label="Crear mi cuenta" icon="person-add-outline" loading={busy} disabled={busy} onPress={submit} />
      <Card style={{ marginTop: spacing.lg }}>
        <Text style={type.overline}>¿CÓMO SIGUE?</Text>
        {[`Pagas tu primer mes (${formatCRC(ENROLLMENT_FEE_CRC)}) con tarjeta, PayPal o SINPE Móvil.`, 'Cuando el pago se confirma, tu cuenta se activa sola.', `Entras con tu ${WEB ? 'usuario' : 'correo'} y tu contraseña.`].map((t, i) => (
          <Text key={t} style={[type.body, { marginTop: 6 }]}>{i + 1}. {t}</Text>
        ))}
      </Card>
      <Button label="Ya tengo cuenta · Ingresar" variant="ghost" style={{ marginTop: spacing.sm }} onPress={() => router.replace('/login')} />
    </Screen>
  );
}
