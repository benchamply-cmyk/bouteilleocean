import { Text, View } from 'react-native';
import type { Draft, Kind, Part } from '../../core/types.ts';
import { closedText, elements, paragraphs, PREVIEW_MAX, show, touch, words } from '../../core/voile.ts';
import { C, Check, Field, F, Nom, S, SurNuit, T_NUIT, useLook } from './ui';
import { tr } from '../../core/langue.ts';

/** Texte d'une bouteille fermée : les passages visibles, et la place de ceux qui sont cachés. */
export function TexteFerme({ parts, color, lines }: { parts: Part[]; color?: string; lines?: number }) {
  const { T } = useLook();
  return <Text numberOfLines={lines} style={[T.lettre, color ? { color } : null]}>{parts.map((p, i) => (p.hidden
    ? <Text key={i} style={{ backgroundColor: C.jaune, color: C.nuit, fontFamily: F.gras, fontSize: 14 }}>{`\u00a0\u00a0${tr('caché')}\u00a0\u00a0`}</Text> : <Text key={i}>{p.text}</Text>))}</Text>;
}

/** Une case par élément, cochée pour le cacher jusqu'à l'ouverture. */
export function Voiles({ d, put, name, cover, files }: { d: Draft; put: (more: Partial<Draft>) => void; name: string; cover: boolean; files: { id: string; kind: Kind }[] }) {
  const { P, T } = useLook();
  const text = paragraphs(d), all = elements(d, { name, cover, files }), seen = all.filter((e) => e.shown), get = (k: string) => seen.find((e) => e.key === k)?.text;
  const parts = d.shown.includes('body') ? d.parts! : closedText({ body: '', preview: d.preview, parts: d.parts });
  const open = seen.filter((e) => !['title', 'from', 'spot', 'city'].includes(e.key)), place = [get('spot'), get('city')].filter(Boolean).join(', ');
  const row = { borderTopWidth: 1, borderTopColor: P.trait, paddingVertical: 10, gap: 4 } as const, mark = { backgroundColor: C.jaune, color: C.nuit } as const;
  return (
    <View style={S.bloc}>
      <Text style={T.p}>{tr('En jaune, ce qui reste caché jusqu\'à l\'ouverture. Dans un paragraphe, touche un mot pour en montrer seulement le début.')}</Text>
      <View>
        {text.map((p, i) => <View key={p.at} style={row}>
          <Text style={T.lettre}>{words(p.text).map((w) => <Text key={w.at} onPress={() => put(show(d, p, touch(p, w)))} style={w.at + w.text.trimEnd().length <= p.seen ? null : mark}>{`${w.text.trimEnd()} `}</Text>)}</Text>
          <Check label={tr('Cacher')} say={tr`Cacher : ${tr`paragraphe ${i + 1}`}`} on={!p.seen} onPress={() => put(show(d, p, p.seen ? 0 : p.text.length))} />
        </View>)}
        {all.map((e) => <View key={e.key} style={row}>
          <Text style={T.doux}>{e.label}</Text>
          {e.text ? <Text style={[T.lettre, e.shown ? null : { alignSelf: 'flex-start' }, e.shown ? null : mark]}>{e.text}</Text> : null}
          {e.locked ? <Text style={T.doux}>{tr('La carte montre une zone : il reste caché.')}</Text>
            : <Check label={tr('Cacher')} say={tr`Cacher : ${e.label}`} on={!e.shown} onPress={() => put(e.set(!e.shown))} />}
        </View>)}
      </View>
      {text.some((p) => p.seen > 0) ? null : <Field ecrit label={tr('Une accroche à lire avant de l\'ouvrir (facultatif)')} multiline maxLength={PREVIEW_MAX} placeholder={tr("Un indice, le début de l'histoire…")} value={d.preview} onChangeText={(preview) => put({ preview })} />}
      <Text style={T.label}>{tr('Avant de l\'ouvrir, on verra')}</Text>
      <SurNuit.Provider value><View style={{ backgroundColor: C.nuit, borderRadius: 14, padding: 16, gap: 4 }}>
        <Nom said={get('title')} or={tr('Bouteille n° …')} />
        {place ? <Text style={[T_NUIT.lettre, { fontSize: 18, lineHeight: 24 }]}>{place}</Text> : null}
        {get('from') ? <Text style={T_NUIT.doux}>{tr`Par ${get('from')!}`}</Text> : null}
        {parts.length ? <TexteFerme parts={parts} color={C.blanc} lines={8} /> : <Text style={T_NUIT.doux}>{tr('Aucun aperçu')}</Text>}
        {open.length ? <Text style={T_NUIT.doux}>{open.map((e) => e.label).join(', ')}</Text> : null}
      </View></SurNuit.Provider>
    </View>
  );
}
