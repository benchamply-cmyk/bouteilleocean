import { Text, View } from 'react-native';
import { cutAt, cutOf, PREVIEW_MAX, step, touch, words } from '../../core/apercu.ts';
import type { Draft } from '../../core/types.ts';
import { C, Field, Link, S, useLook } from './ui';
import { tr } from '../../core/langue.ts';

/** La feuille, à surligner : en jaune, ce qui se lira seulement sur place. Le début, en blanc, est l'aperçu lu par tout le monde. */
export function Surligner({ d, put }: { d: Draft; put: (more: Partial<Draft>) => void }) {
  const { P, T } = useLook();
  const cut = cutOf(d), body = d.body.trim();
  // Une bouteille sans texte, ou un aperçu écrit à part avant ce choix : il reste un champ libre.
  if (!body || cut === null) return (
    <View style={S.bloc}>
      <Field label={tr('Un aperçu à lire sur la carte (facultatif)')} multiline maxLength={PREVIEW_MAX} placeholder={tr("Un indice, le début de l'histoire…")} value={d.preview} onChangeText={(preview) => put({ preview })} />
      {body ? <Link label={tr('Surligner plutôt mon message')} onPress={() => put(cutAt(d, 0))} /> : null}
    </View>
  );
  const go = (at: number) => put(cutAt(d, at)), all = cut >= d.body.trimEnd().length;
  return (
    <View style={S.bloc}>
      <Text style={T.p}>{tr('En jaune, ce qui se lira seulement sur place. Touche un mot pour déplacer la limite.')}</Text>
      <View style={{ borderWidth: 3, borderColor: P.bord, padding: 14 }}>
        <Text style={T.lettre}>{words(d.body).map((w) => <Text key={w.at} onPress={() => go(touch(cut, w))} style={w.at + w.text.trimEnd().length <= cut ? null : { backgroundColor: C.jaune, color: C.nuit }}>{w.text}</Text>)}</Text>
      </View>
      <View style={[S.ligne, { flexWrap: 'wrap', gap: 22 }]}>
        {all ? null : <Link label={tr('Montrer une phrase de plus')} onPress={() => go(step(d.body, cut, true))} />}
        {cut ? <Link label={tr('Montrer une phrase de moins')} onPress={() => go(step(d.body, cut, false))} /> : null}
      </View>
      <Text accessibilityLiveRegion="polite" style={T.doux}>{all ? tr('Tout le message se lit sur la carte.') : cut ? tr`Le début se lit partout, ${PREVIEW_MAX} caractères au plus. La suite se lit sur place.` : tr('Rien ne se lit avant d\'être sur place.')}</Text>
    </View>
  );
}
