import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { AGE, MOTIFS, TERMS, type Motif } from '../../core/textes.ts';
import { api } from './api';
import { Button, Check, Field, Link, Options, S, Status, useSay, useLook } from './ui';
import { tr } from '../../core/langue.ts';

/** Accord demandé une fois par compte, et de nouveau si les conditions changent. */
export function Accord({ done }: { done: () => void }) {
  const { navigate } = useNavigation(), [on, setOn] = useState(false), [say, , run] = useSay();
  return (
    <View style={S.bloc}>
      <Check label={tr`J'ai au moins ${AGE} ans et j'accepte les conditions d'utilisation.`} on={on} onPress={() => setOn(!on)} />
      <Link label={tr("Lire les conditions")} onPress={() => navigate('conditions')} />
      <Link label={tr("Ce que le service garde")} onPress={() => navigate('confidentialite')} />
      <Status say={say} />
      <Button big disabled={!on} label={tr("Accepter")} onPress={() => run(async () => { await api('POST', '/me/terms', { terms: TERMS }); done(); })} />
    </View>
  );
}

/** Lien puis formulaire de signalement : un motif, et quelques mots si on veut. */
export function Signaler({ label, what, send, sent }: { label: string; what: 'message' | 'mot'; send: (r: { kind: Motif; reason: string }) => Promise<{ removed?: boolean }>; sent?: () => unknown }) {
  const { T } = useLook();
  const [open, setOpen] = useState(false), [kind, setKind] = useState<Motif | null>(null), [why, setWhy] = useState(''), [thanks, setThanks] = useState(''), [say, , run] = useSay();
  if (thanks) return <Text style={T.p}>{thanks}</Text>;
  if (!open) return <Link label={label} onPress={() => setOpen(true)} />;
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Qu\'est-ce qui ne va pas ?')}</Text>
      <Options value={kind} onPick={setKind} list={MOTIFS.map((m) => [m.id, m.label] as [Motif, string])} />
      <Field label={tr("Quelques mots pour aider, si tu veux")} multiline maxLength={500} value={why} onChangeText={setWhy} />
      <Status say={say} />
      <Button disabled={!kind} label={tr("Envoyer le signalement")} onPress={() => run(async () => {
        const { removed } = await send({ kind: kind!, reason: why });
        setThanks(what === 'mot' ? tr('Merci. Le mot est retiré de ta bouteille et sera vérifié.') : removed ? tr('Merci. La bouteille est retirée en attendant une vérification.') : tr('Merci. Une personne va vérifier la bouteille. Elle reste visible en attendant.'));
        await sent?.();
      })} />
    </View>
  );
}
