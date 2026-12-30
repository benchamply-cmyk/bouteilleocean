import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { INVITE_SUBJECT } from '../../core/textes.ts';
import { tr } from '../../core/langue.ts';
import { getConfig } from './api';
import { session } from './stock';
import { F, Link, S, useStock, useT } from './ui';

/** Pendant la bêta, seules les adresses invitées ont un compte. À dire avant d'écrire, pas au moment de jeter. Rien pour une personne connectée, sans réseau, ou une fois la bêta finie. */
export function Invitation({ text, covered = 0 }: { text: string; /** Hauteur du bas cachée par la feuille posée dessus. */ covered?: number }) {
  useStock();
  const T = useT();
  const out = !session.get(), [contact, setContact] = useState<string | null>(null);
  useEffect(() => { if (out) void getConfig().then((c) => { if (c.beta) setContact(c.contact); }).catch(() => {}); }, [out]);
  if (!out || contact === null) return null;
  return (
    <View style={[S.bloc, { gap: 4, marginBottom: covered }]}>
      <Text style={T.p}><Text style={{ fontFamily: F.gras }}>{tr('Pas encore invité ?')}</Text> {text}</Text>
      {contact ? <Link label={tr('Demander une invitation')} onPress={() => Linking.openURL(`mailto:${contact}?subject=${encodeURIComponent(INVITE_SUBJECT)}`)} /> : null}
    </View>
  );
}
