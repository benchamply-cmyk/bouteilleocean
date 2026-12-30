import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { DOCS, partsFor } from '../../../core/textes.ts';
import { getConfig } from '../api';
import type { Props } from '../nav';
import { Link, Page, S, useLook } from '../ui';
import { tr } from '../../../core/langue.ts';

/** Texte légal, le même que sur le site. */
export function Texte({ route }: Props<'confidentialite' | 'conditions' | 'mentions'>) {
  const { T } = useLook();
  const [contact, setContact] = useState('');
  useEffect(() => { getConfig().then((c) => setContact(c.contact)).catch(() => {}); }, []);
  return (
    <Page>
      {partsFor(DOCS[route.name], 'app').map((p) => <View key={p.title} style={S.bloc}><Text accessibilityRole="header" style={T.h2}>{p.title}</Text>{p.items.map((t) => <Text key={t} style={T.p}>{t}</Text>)}</View>)}
      {contact ? <Link label={tr`Nous écrire : ${contact}`} onPress={() => Linking.openURL(`mailto:${contact}`)} /> : null}
    </Page>
  );
}
