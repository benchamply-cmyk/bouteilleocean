import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { channels, channelUrl, DRAWN, LOGOS, mapsUrl, NAMES, SCHEMES, type Channel, type Maps, type Thing } from '../../core/canaux.ts';
import { Button, Rond, S, Status, SurNuit, useLook, useSay, COINS } from './ui';
import { tr } from '../../core/langue.ts';

/** Envoie par une app. Instagram ne laisse pas préparer un message : il est copié, à coller. */
export async function sendBy(c: Channel, t: Thing): Promise<void> {
  if (c === 'instagram') await Clipboard.setStringAsync(t.message);
  try { await Linking.openURL(channelUrl(c, t, 'app')); } catch { throw new Error(tr('Cette app ne s\'ouvre pas ici. Choisis-en une autre.')); }
}
export const COPIED = tr('Message copié. Colle-le dans Instagram, qui ne laisse pas une autre app le préparer.');

/** Les apps du menu présentes sur ce téléphone. */
async function present(): Promise<Channel[]> {
  const found = await Promise.all((Object.entries(SCHEMES) as [Channel, string][]).map(async ([c, url]) => ((await Linking.canOpenURL(url).catch(() => false)) ? c : null)));
  return found.filter((c) => c !== null);
}

/** Feuille de partage, en bas de l'écran. « Plus d'apps » ouvre celle du téléphone. */
export function FeuillePartage({ thing, open, close }: { thing: Thing; open: boolean; close: () => void }) {
  const { P, T } = useLook(), inset = useSafeAreaInsets();
  const [here, setHere] = useState<Channel[]>([]), [say, setSay, run] = useSay();
  useEffect(() => { if (open) { setSay(null); void present().then(setHere); } }, [open]);
  const tile = (key: string, label: string, act: () => unknown) => {
    const logo = LOGOS[key as Channel];
    return (
      <Pressable key={key} accessibilityRole="button" onPress={() => void run(async () => { await act(); })} style={({ pressed }) => ({ width: 78, alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: P.plein }}>
          <Svg width={26} height={26} viewBox="0 0 24 24"><Path d={logo ?? DRAWN[key as keyof typeof DRAWN]} fill={logo ? P.surPlein : 'none'} stroke={logo ? 'none' : P.surPlein} strokeWidth={2} /></Svg>
        </View>
        <Text style={[T.doux, { textAlign: 'center' }]}>{label}</Text>
      </Pressable>
    );
  };
  const map = (m: Maps) => tile(m, NAMES[m], () => Linking.openURL(mapsUrl(m, thing.spot!)));
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 14 } as const;
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <SurNuit.Provider value={false}>
        <Pressable accessible={false} style={{ flex: 1, backgroundColor: 'rgba(18,72,95,0.35)' }} onPress={close} />
        <ScrollView style={{ flexGrow: 0, maxHeight: '80%', backgroundColor: P.fond, ...COINS }} contentContainerStyle={[S.page, { paddingBottom: inset.bottom + 20 }]}>
          <Text accessibilityRole="header" style={T.h2}>{tr('Partager')}</Text>
          <View style={row}>
            {channels(thing, 'app', (c) => here.includes(c)).map((c) => tile(c, NAMES[c], async () => { await sendBy(c, thing); if (c === 'instagram') setSay({ text: COPIED }); else close(); }))}
            {tile('copier', tr('Copier le lien'), async () => { await Clipboard.setStringAsync(thing.url); setSay({ text: tr('Lien copié') }); })}
            {tile('plus', tr('Plus d\'apps'), async () => { if ((await Share.share({ message: thing.message })).action !== Share.dismissedAction) close(); })}
          </View>
          <Status say={say} />
          {thing.spot ? <><Text accessibilityRole="header" style={T.h2}>{tr('Voir l\'endroit')}</Text><View style={row}>{map('maps')}{Platform.OS === 'ios' ? map('plans') : null}</View></> : null}
          <Button kind="contour" label={tr('Fermer')} onPress={close} />
        </ScrollView>
      </SurNuit.Provider>
    </Modal>
  );
}

/** Bouton et sa feuille. */
export function Partager({ thing, label = tr('Partager'), kind, big }: { thing: Thing; label?: string; kind?: 'plein' | 'contour'; big?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><Button big={big} kind={kind} label={label} onPress={() => setOpen(true)} /><FeuillePartage thing={thing} open={open} close={() => setOpen(false)} /></>;
}

/** Bouton rond du haut de l'écran, et sa feuille. */
export function RondPartager({ thing }: { thing: Thing }) {
  const [open, setOpen] = useState(false);
  return <><Rond name="partager" kind="nu-clair" label={tr('Partager')} onPress={() => setOpen(true)} /><FeuillePartage thing={thing} open={open} close={() => setOpen(false)} /></>;
}
