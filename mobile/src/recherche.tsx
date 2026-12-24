import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { countryAt, type Country } from '../../core/passeport.ts';
import { ALL, KINDS, type Search } from '../../core/recherche.ts';
import type { PublicBottle } from '../../core/types.ts';
import { countryName, loadCountries } from './pays';
import { C, Field, Link, S, T } from './ui';
import { tr } from '../../core/langue.ts';

function Puces<V extends string>({ label, value, list, onPick }: { label: string; value: V; list: [V, string][]; onPick: (v: V) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map(([v, text]) => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: v === value }} onPress={() => onPick(v)}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 3, borderColor: C.nuit, backgroundColor: v === value ? C.nuit : 'transparent' }}>
          <Text style={[T.label, v === value && { color: C.jaune }]}>{text}</Text>
        </Pressable>)}
      </View>
    </View>
  );
}

const places = new Map<string, string | null>();
/** Pays d'une bouteille, calculé une fois. */
export const countryOf = (countries: Country[]) => (b: PublicBottle): string | null => { if (!countries.length) return null; if (!places.has(b.id)) places.set(b.id, countryAt(countries, b)); return places.get(b.id)!; };

/** Champs de recherche de la carte, repliés tant qu'on n'en a pas besoin. */
export function Recherche({ all, value, onChange, countries, setCountries }: { all: PublicBottle[]; value: Search; onChange: (s: Search) => void; countries: Country[]; setCountries: (c: Country[]) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open && !countries.length) void loadCountries().then(setCountries); }, [open, countries.length, setCountries]);
  if (!open) return <Link label={tr("Chercher et filtrer")} onPress={() => setOpen(true)} />;
  const codes = [...new Set(all.map(countryOf(countries)))].filter((c) => c !== null).map((c): [string, string] => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  return (
    <View style={S.bloc}>
      <Field label={tr("Contient")} placeholder={tr("Un mot, un prénom")} value={value.text} onChangeText={(text) => onChange({ ...value, text })} autoCorrect={false} returnKeyType="search" />
      <Puces label={tr("Lesquelles")} value={value.kind} list={KINDS} onPick={(kind) => onChange({ ...value, kind })} />
      {codes.length > 1 ? <Puces label={tr("Pays")} value={value.country} list={[['', tr('Partout')], ...codes]} onPick={(country) => onChange({ ...value, country })} /> : null}
      <Link label={tr("Fermer la recherche")} onPress={() => { onChange({ ...ALL }); setOpen(false); }} />
    </View>
  );
}
