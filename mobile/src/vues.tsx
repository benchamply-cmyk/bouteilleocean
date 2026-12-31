import { Pressable, Text, View } from 'react-native';
import { VUES, type Vue } from '../../core/affichages.ts';
import { C, F, useLook } from './ui';
import { tr } from '../../core/langue.ts';

/** « Notre Carte » ou le globe 3D : deux boutons côte à côte, posés sur la carte. */
export function ChoixVue({ vue, onPick }: { vue: Vue; onPick: (v: Vue) => void }) {
  const { P } = useLook();
  return (
    <View accessibilityLabel={tr('Affichage de la carte')} style={{ flexDirection: 'row', padding: 2, borderRadius: 24, backgroundColor: P.fond }}>
      {VUES.map(([v, label, hint]) => <Pressable key={v} accessibilityRole="button" accessibilityHint={hint} accessibilityState={{ selected: v === vue }} onPress={() => { if (v !== vue) onPick(v); }}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: v === vue ? P.plein : 'transparent' }}>
        <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.texte, fontSize: 16, color: v === vue ? C.nuit : P.encre }}>{label}</Text>
      </Pressable>)}
    </View>
  );
}
