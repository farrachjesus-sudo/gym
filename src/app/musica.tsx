import React from 'react';
import { Text } from 'react-native';
import { Card, Header, Screen, SectionTitle } from '../components/ui';
import { MusicPlayer } from '../components/MusicPlayer';
import { withRole } from '../components/guards';
import { TRACKS } from '../services/audio/tracks';
import { type } from '../theme';

function Musica() {
  return (
    <Screen>
      <Header overline="IDENTIDAD SONORA" title="Música de entrenamiento" />
      <MusicPlayer />
      <SectionTitle overline="AMBIENTES" title="Tres modos" />
      {Object.values(TRACKS).map((t) => (
        <Card key={t.id}>
          <Text style={type.overline}>{t.title}</Text>
          <Text style={[type.body, { marginTop: 4 }]}>{t.subtitle} · {t.bpm} BPM</Text>
          <Text style={type.small}>{t.license}</Text>
        </Card>
      ))}
    </Screen>
  );
}
export default withRole('any', Musica);
