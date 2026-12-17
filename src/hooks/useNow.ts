import { useEffect, useState } from 'react';

/** Hora actual como estado (se refresca periódicamente) para no llamar a Date.now() durante el render. */
export function useNow(refreshMs = 30000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), refreshMs);
    return () => clearInterval(id);
  }, [refreshMs]);
  return now;
}
