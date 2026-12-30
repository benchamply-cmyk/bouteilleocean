import { openAuthSessionAsync } from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { Access, Mode, Ticket } from '../../core/types.ts';
import { api } from './api';
import { DEVICE } from './appareils';
import { Button, Field, Link, S, Status, useLook, useSay } from './ui';
import { LANG, tr } from '../../core/langue.ts';

export type Outside = 'apple' | 'google';
export type Swap = (more?: object) => Promise<Ticket>;
export const withLabel = (m: Outside): string => (m === 'apple' ? tr('Continuer avec Apple') : tr('Continuer avec Google'));
const nameOf = (m: Mode): string => ({ telephone: tr('Téléphone'), apple: tr('Apple'), google: tr('Google') })[m];

/** Ouvre Google ou Apple dans le navigateur du téléphone, puis revient avec un billet. Null si la personne a fermé la page. */
export async function outside(who: Outside, link = false): Promise<Swap | null> {
  const { url, proof } = await api<{ url: string; proof: string }>('POST', '/auth/depart', { with: who, app: true, link, lang: LANG });
  const r = await openAuthSessionAsync(url, 'bouteilleocean://connexion');
  if (r.type !== 'success') return null;
  const billet = /[?&]billet=([A-Za-z0-9_-]+)/.exec(r.url)?.[1];
  if (!billet) throw new Error(tr('La connexion n\'a pas abouti. Réessaie.'));
  return (more = {}) => api<Ticket>('POST', '/auth/billet', { billet, proof, lang: LANG, device: DEVICE, ...more });
}

/** Dans les réglages : ajouter ou retirer un téléphone, Google ou Apple. Rien ne paraît tant que le serveur n'en propose aucun. */
export function Acces() {
  const { T } = useLook();
  const [a, setA] = useState<Access>({ linked: [], offered: [] }), [step, setStep] = useState<'' | 'numero' | 'code'>('');
  const [phone, setPhone] = useState(''), [code, setCode] = useState(''), [say, , run] = useSay();
  const load = async () => setA(await api<Access>('GET', '/me/acces'));
  useEffect(() => { void load().catch(() => {}); }, []);
  const all = (['telephone', 'apple', 'google'] as Mode[]).filter((m) => a.offered.includes(m) || a.linked.includes(m));
  const add = (m: Mode) => run(async () => { if (m === 'telephone') { setStep('numero'); return; } const swap = await outside(m, true); if (swap) { await swap(); await load(); } });
  if (!all.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Autres façons de me connecter')}</Text>
      {all.map((m) => <View key={m} style={[S.ligne, { justifyContent: 'space-between' }]}>
        <Text style={[T.p, { flex: 1 }]}>{nameOf(m)}</Text>
        {a.linked.includes(m) ? <Link label={tr('Retirer')} onPress={() => run(async () => { await api('DELETE', `/me/acces/${m}`); await load(); })} /> : <Link label={tr('Ajouter')} onPress={() => add(m)} />}
      </View>)}
      {step === 'numero' ? <>
        <Field label={tr('Numéro de téléphone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" />
        <Button label={tr('Recevoir un code par SMS')} onPress={() => run(async () => { await api('POST', '/me/acces/telephone/code', { email: phone, lang: LANG }); setCode(''); setStep('code'); })} />
      </> : null}
      {step === 'code' ? <>
        <Field label={tr('Code à 6 chiffres')} value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={7} />
        <Button label={tr('Continuer')} onPress={() => run(async () => { await api('POST', '/me/acces/telephone', { email: phone, code }); setStep(''); await load(); })} />
      </> : null}
      <Status say={say} />
    </View>
  );
}
