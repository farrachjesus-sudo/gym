import React from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Hero } from '../../components/brand';
import { Badge, Card, Empty, Header, Screen, SectionTitle } from '../../components/ui';
import { OfficialVideo } from '../../components/live/OfficialVideo';
import { withRole } from '../../components/guards';
import { useDb } from '../../data/store';
import { AREA_LABEL } from '../../domain/models';
import { officialVideo } from '../../domain/videos';
import { colors, spacing, type } from '../../theme';

function Ejercicio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const e = db.exercises.find((x) => x.id === id);
  const video = officialVideo(db.exerciseVideos, id);
  if (!e) return <Screen><Header title="Ejercicio" /><Empty title="No encontrado" /></Screen>;
  return (
    <Screen>
      <Header overline={AREA_LABEL[e.area].toUpperCase()} title={e.name} />
      <Hero slot={e.area} height={180}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Badge label={e.level} /><Badge label={e.category} tone="muted" />
        </View>
      </Hero>
      <Card>
        <Text style={type.small}>Equipamiento: <Text style={{ color: colors.white }}>{e.equipment}</Text></Text>
        <Text style={type.small}>Músculos: <Text style={{ color: colors.white }}>{e.muscles}</Text></Text>
      </Card>
      {video ? <OfficialVideo video={video} /> : <Card><Text style={type.small}>El video oficial de este ejercicio está en producción. Mientras tanto, tu entrenador te muestra la técnica en sesión.</Text></Card>}
      <SectionTitle overline="TÉCNICA" title="Instrucciones" />
      {e.instructions.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12, marginBottom: spacing.md }}>
          <Text style={{ color: colors.gold, fontWeight: '900', fontSize: 16, width: 22 }}>{i + 1}</Text>
          <Text style={[type.body, { flex: 1 }]}>{s}</Text>
        </View>
      ))}
      <SectionTitle overline="SEGURIDAD" title="Puntos clave" />
      {e.safety.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, marginBottom: 8 }}>
          <Ionicons name="shield-checkmark" size={18} color={colors.gold} />
          <Text style={[type.body, { flex: 1 }]}>{s}</Text>
        </View>
      ))}
    </Screen>
  );
}
export default withRole('any', Ejercicio);
