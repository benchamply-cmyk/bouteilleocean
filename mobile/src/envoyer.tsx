import { useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { codeOf, firstName, letterSubject, letterText, letterUrl, mention, readContact, wayOf, WAYS, wayUrl, type Way } from '../../core/partage.ts';
import type { MyBottle } from '../../core/types.ts';
import { SITE } from './api';
import { load, save } from './stock';
import { Button, Field, Link, S, Status, useLook, useSay } from './ui';
import { tr } from '../../core/langue.ts';

/** Contact et mots du lien, par bouteille. Ils restent sur ce téléphone : le serveur ne les reçoit pas. */
export const SENDS = 'envois';
type Kept = { contact?: string; words?: string };
const known = (id: string): Kept => load<Record<string, Kept>>(SENDS, {})[id] ?? {};
const keep = (id: string, more: Kept): void => save(SENDS, { ...load<Record<string, Kept>>(SENDS, {}), [id]: { ...known(id), ...more } });

function useContact(id: string) {
  const [text, setText] = useState(() => known(id).contact ?? '');
  return { text, contact: readContact(text), set: (contact: string) => { setText(contact); keep(id, { contact }); } };
}
const input = { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'off', placeholder: tr('lea@exemple.fr, +33 6…, @lea') } as const;

/** Pendant l'écriture : le contact, pour l'envoi juste après le jet, et la mention Instagram dans la bouteille. */
export function ContactField({ id, recipient, onRecipient }: { id: string; recipient: string; onRecipient: (v: string) => void }) {
  const { T } = useLook();
  const { text, contact, set } = useContact(id);
  return (
    <View style={{ gap: 6 }}>
      <Field label={tr('Son e-mail, téléphone ou compte Instagram (facultatif)')} value={text} onChangeText={set} {...input} />
      <Text style={T.doux}>{tr('Pour l\'envoyer en un geste, juste après le jet. Gardé sur cet appareil seulement.')}</Text>
      {contact?.kind === 'instagram' && !recipient.includes('@') ? <Link label={tr`Écrire aussi @${contact.value} dans la bouteille`} onPress={() => onRecipient(mention(recipient, contact.value))} /> : null}
    </View>
  );
}

/** Une fois jetée : le texte du lien, puis l'envoi par l'app de messagerie de la personne. */
export function Envoyer({ b }: { b: MyBottle }) {
  const { T } = useLook();
  const { text, contact, set } = useContact(b.id), name = firstName(b.recipient);
  const [words, setWords] = useState(() => known(b.id).words ?? (name ? tr`Pour ${name}` : tr('Une bouteille pour toi'))), [say, setSay, run] = useSay();
  const url = letterUrl(SITE, b.secret!, words), message = letterText(b.recipient, url), best = wayOf(contact);
  const share = () => Share.share({ message }).catch(() => {});
  const send = (w: Way) => run(async () => {
    // Instagram ne laisse pas une autre app préparer un message : le texte se copie dans la feuille de partage, puis le profil s'ouvre.
    if (w === 'instagram') { setSay({ text: tr('Copie le message, puis colle-le dans la conversation : Instagram ne laisse pas une autre app le préparer.') }); if ((await Share.share({ message })).action === Share.dismissedAction) return; }
    try { await Linking.openURL(wayUrl(w, contact, message, letterSubject())); } catch { throw new Error(tr('Cette app ne s\'ouvre pas ici. Choisis-en une autre.')); }
  });
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{name ? tr`Envoie-la à ${name}` : tr('Envoie-la')}</Text>
      <Field label={tr('Son e-mail, téléphone ou @compte Instagram')} value={text} onChangeText={set} {...input} />
      {best ? <Button big label={tr`${WAYS.find(([w]) => w === best)![1]}, à ${contact!.kind === 'instagram' ? `@${contact!.value}` : contact!.value}`} onPress={() => send(best)} /> : null}
      <View style={S.actions}>{WAYS.filter(([w]) => w !== best).map(([w, label]) => <Button key={w} kind="contour" label={label} onPress={() => send(w)} />)}<Button kind="contour" label={tr('Autre app')} onPress={share} /></View>
      <Status say={say} />
      {codeOf(b.secret!) ? <Field label={tr('Le texte du lien')} maxLength={60} value={words} onChangeText={(v) => { setWords(v); keep(b.id, { words: v }); }} /> : null}
      <Text selectable style={T.doux}>{url}</Text>
      <Text style={T.doux}>{tr('Le message part de ton téléphone, en ton nom. Son contact n\'est pas envoyé à Bouteille Ocean.')}</Text>
    </View>
  );
}
