import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { getConfig } from './api';
import { session } from './stock';
import { F, useStock, useLook } from './ui';

/** Pendant la bêta, seules les adresses invitées ont un compte. À dire avant d'écrire, pas au moment de jeter. Rien pour une personne connectée, sans réseau, ou une fois la bêta finie. */
export function Invitation({ text, covered = 0 }: { text: string; /** Hauteur du bas cachée par la feuille posée dessus. */ covered?: number }) {
  const { T } = useLook();
  useStock();
  const out = !session.get(), [beta, setBeta] = useState(false);
  useEffect(() => { if (out) void getConfig().then((c) => setBeta(c.beta)).catch(() => {}); }, [out]);
  return out && beta ? <Text style={[T.p, { fontFamily: F.gras, marginBottom: covered }]}>{text}</Text> : null;
}
