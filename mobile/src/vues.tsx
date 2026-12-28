import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { MapType } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EARTH_PROJECT, googleEarthUrl, OUT, type Point } from '../../core/geo.ts';
import { changed, load, save } from './stock';
import { Button, C, F, Link, Options, S, SurNuit, T, useStock } from './ui';
import { tr } from '../../core/langue.ts';

export type Vue = Extract<MapType, 'standard' | 'satellite' | 'hybrid' | 'terrain'>;
const VUES: [Vue, string][] = [['standard', tr('Plan')], ['satellite', tr('Satellite')], ['hybrid', tr('Satellite et noms')], ['terrain', tr('Relief')]];

/** Affichage choisi, commun à toutes les cartes de l'app et retenu. Apple Plans n'a pas de relief. */
export function useVue(google: boolean): [Vue, [Vue, string][]] {
  useStock();
  const list = VUES.filter(([v]) => google || v !== 'terrain'), kept = load<Vue>('carte-vue', 'standard');
  return [list.some(([v]) => v === kept) ? kept : 'standard', list];
}

/** Bouton posé sur la carte, et sa feuille de choix. `sight` donne le lieu regardé et la hauteur visible, en km. */
export function ChoixVue({ vue, list, top, sight }: { vue: Vue; list: [Vue, string][]; top: number; sight: () => { p: Point; km: number } | null }) {
  const [open, setOpen] = useState(false), inset = useSafeAreaInsets(), close = () => setOpen(false);
  const earth = () => { const s = sight(); close(); if (s) return Linking.openURL(googleEarthUrl(s.p, Math.min(20_000, Math.max(0.5, s.km * 1.6)))); };
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={tr("Affichage de la carte")} accessibilityValue={{ text: list.find(([v]) => v === vue)![1] }} onPress={() => setOpen(true)}
      style={({ pressed }) => ({ position: 'absolute', top: top + 10, right: 10, minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: C.nuit, opacity: pressed ? 0.75 : 1 })}>
      <Text style={{ fontFamily: F.gras, fontSize: 16, color: C.jaune }}>{tr('Affichage')}</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <SurNuit.Provider value={false}>
        <Pressable accessible={false} style={{ flex: 1, backgroundColor: 'rgba(6,58,79,0.35)' }} onPress={close} />
        <ScrollView style={{ flexGrow: 0, maxHeight: '80%', backgroundColor: C.jaune }} contentContainerStyle={[S.page, { paddingBottom: inset.bottom + 20 }]}>
          <Text accessibilityRole="header" style={T.h2}>{tr('Affichage de la carte')}</Text>
          <Options value={vue} list={list} onPick={(v) => { save('carte-vue', v); changed(); close(); }} />
          <View style={S.bloc}>
            <Button kind="contour" label={`${tr('Voir sur Google Earth')} ${OUT}`} onPress={() => { close(); return Linking.openURL(EARTH_PROJECT); }} />
            <Text style={T.doux}>{tr('Toutes les bouteilles publiques, hors de l\'app.')}</Text>
          </View>
          <View style={S.bloc}>
            <Button kind="contour" label={tr("Voir en 3D dans Google Earth")} onPress={earth} />
            <Text style={T.doux}>{tr('Cet endroit s\'ouvre dans Google Earth, sans les bouteilles.')}</Text>
          </View>
          <Link label={tr("Fermer")} onPress={close} />
        </ScrollView>
      </SurNuit.Provider>
    </Modal>
  </>;
}
