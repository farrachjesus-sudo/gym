import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { withRole } from '../../components/guards';
import { PhysioThread, usePhysioChat } from '../../components/PhysioThread';
import { Header } from '../../components/ui';

function FisioChat() {
  const { id, nombre } = useLocalSearchParams<{ id: string; nombre?: string }>();
  const { msgs, reload } = usePhysioChat(id, 'physio');
  return <PhysioThread side="physio" clientId={id} msgs={msgs ?? []} reload={reload} header={<Header overline="CLIENTE" title={nombre ?? 'Conversación'} />} />;
}
export default withRole('physio', FisioChat);
