import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VUES, type Vue } from '../../core/affichages.ts';
import { EARTH_PROJECT, OUT } from '../../core/geo.ts';
import { C, Icone, Link, Options, S, SurNuit, useLook } from './ui';
import { tr } from '../../core/langue.ts';

/** Bouton de la carte, et sa feuille de choix. */
export function ChoixVue({ vue, onPick }: { vue: Vue; onPick: (v: Vue) => void }) {
  const { P, T } = useLook();
  const [open, setOpen] = useState(false), inset = useSafeAreaInsets(), close = () => setOpen(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={tr("Affichage de la carte")} accessibilityValue={{ text: VUES.find(([v]) => v === vue)![1] }} onPress={() => setOpen(true)}
      style={({ pressed }) => ({ width: 50, height: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: C.nuit, opacity: pressed ? 0.75 : 1 })}>
      <Icone name="vues" color={C.jaune} />
    </Pressable>
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <SurNuit.Provider value={false}>
        <Pressable accessible={false} style={{ flex: 1, backgroundColor: 'rgba(6,58,79,0.35)' }} onPress={close} />
        <ScrollView style={{ flexGrow: 0, maxHeight: '80%', backgroundColor: P.fond }} contentContainerStyle={[S.page, { paddingBottom: inset.bottom + 20 }]}>
          <Text accessibilityRole="header" style={T.h2}>{tr('Affichage de la carte')}</Text>
          <Options value={vue} list={VUES} onPick={(v) => { close(); onPick(v); }} />
          {vue === 'earth' ? <Link label={`${tr('Ouvrir Google Earth')} ${OUT}`} onPress={() => { close(); return Linking.openURL(EARTH_PROJECT); }} /> : null}
          <Link label={tr("Fermer")} onPress={close} />
        </ScrollView>
      </SurNuit.Provider>
    </Modal>
  </>;
}
