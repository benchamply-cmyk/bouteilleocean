import { useEffect, useRef, useState } from 'react';
import { Keyboard, Linking, Pressable, Text, View } from 'react-native';
import type { Point } from '../../core/geo.ts';
import { CREDIT, findPlace, MIN, placeError, WAIT, type Found } from '../../core/lieux.ts';
import { tr } from '../../core/langue.ts';
import { api } from './api';
import { Field, Link, Status, useLook, type Say } from './ui';

/** Un seul champ pour trouver un endroit : adresse, ville, lien Google Maps ou coordonnées. `text` vidé par l'écran ferme la liste. */
export function Adresse({ text, onText, onPlace }: { text: string; onText: (t: string) => void; onPlace: (p: Point, km: number) => void }) {
  const { P, T } = useLook();
  const [found, setFound] = useState<Found[]>([]), [say, setSay] = useState<Say | null>(null);
  const asked = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined), latest = useRef(text), foundFor = useRef('');
  const stop = () => { asked.current++; clearTimeout(timer.current); foundFor.current = ''; setFound([]); setSay(null); };
  const write = (t: string) => { latest.current = t; onText(t); };
  const choose = (f: Found) => { stop(); Keyboard.dismiss(); write([f.label, f.detail].filter(Boolean).join(', ')); onPlace(f, f.km); setSay({ text: tr('Pour ajuster, touche la carte.') }); };
  const look = async (raw: string) => {
    clearTimeout(timer.current);
    const mine = ++asked.current;
    if (raw.length < MIN) return stop();
    setSay({ text: tr('Recherche…') });
    try {
      const r = await findPlace(api, raw);
      if (mine !== asked.current) return;
      if ('point' in r) { stop(); Keyboard.dismiss(); onPlace(r.point, 1); return setSay({ text: tr('Endroit trouvé. Pour ajuster, touche la carte.') }); }
      foundFor.current = raw;
      setFound(r.places);
      setSay(r.places.length ? null : { text: tr('Rien trouvé. Essaie sans le numéro, ou avec la rue et la ville seulement.') });
    } catch (e) { if (mine === asked.current) { setFound([]); setSay({ text: placeError(e as Error), bad: true }); } }
  };
  const type = (t: string) => {
    write(t);
    clearTimeout(timer.current);
    asked.current++;
    if (t.trim().length < MIN) stop(); else timer.current = setTimeout(() => void look(t.trim()), WAIT);
  };
  // Point choisi autrement, sur la carte ou par la position : la recherche se vide.
  useEffect(() => { if (text !== latest.current) { latest.current = text; stop(); } }, [text]);
  useEffect(() => () => { asked.current++; clearTimeout(timer.current); }, []);
  return (
    <View style={{ gap: 8 }}>
      <Field testID="adresse" label={tr('Chercher une adresse')} placeholder={tr('Rue et ville, ou nom du lieu')} value={text} onChangeText={type} maxLength={1000} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" submitBehavior="submit"
        onSubmitEditing={() => (found.length && foundFor.current === text.trim() ? choose(found[0]) : void look(text.trim()))} />
      <Status say={say} />
      {found.length ? <View style={{ borderWidth: 1, borderRadius: 14, overflow: 'hidden', borderColor: P.bord, backgroundColor: P.carte }}>
        {found.map((f, i) => <Pressable key={`${f.lat} ${f.lon} ${i}`} accessibilityRole="button" onPress={() => choose(f)}
          style={({ pressed }) => ({ minHeight: 56, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: P.trait, opacity: pressed ? 0.6 : 1 })}>
          <Text style={T.label}>{f.label}</Text>{f.detail ? <Text style={T.doux}>{f.detail}</Text> : null}
        </Pressable>)}
        <View style={{ paddingHorizontal: 14 }}><Link label={tr('Données © OpenStreetMap')} onPress={() => Linking.openURL(CREDIT)} /></View>
      </View> : null}
      <Text style={T.doux}>{tr('Un lien Google Maps ou des coordonnées marchent aussi.')}</Text>
    </View>
  );
}
