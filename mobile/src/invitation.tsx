import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';
import { inviteText } from '../../core/invitation.ts';
import { tr } from '../../core/langue.ts';
import type { Invited } from '../../core/types.ts';
import { api, getConfig } from './api';
import { session } from './stock';
import { Button, Confirm, F, Field, S, Status, useLook, useSay, useStock } from './ui';

/** Vrai pour une personne sans compte ouvert ici, pendant la bêta. */
export function useBeta(): boolean {
  useStock();
  const out = !session.get(), [beta, setBeta] = useState(false);
  useEffect(() => { if (out) void getConfig().then((c) => setBeta(c.beta)).catch(() => {}); }, [out]);
  return out && beta;
}

/** Pendant la bêta, seules les adresses invitées ont un compte. À dire avant d'écrire, pas au moment de jeter. Rien pour une personne connectée, sans réseau, ou une fois la bêta finie. */
export function Invitation({ text, covered = 0 }: { text: string; /** Hauteur du bas cachée par la feuille posée dessus. */ covered?: number }) {
  const { T } = useLook();
  return useBeta() ? <Text style={[T.p, { fontFamily: F.gras, marginBottom: covered }]}>{text}</Text> : null;
}

/** Code d'invitation, demandé à la création d'un compte pendant la bêta. Le lien reçu peut y être collé en entier. */
export function ChampInvitation({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { T } = useLook();
  if (!useBeta()) return null;
  return (
    <View style={{ gap: 6 }}>
      <Field testID="invitation" label={tr('Ton invitation')} value={value} onChangeText={onChange} autoCapitalize="characters" autoCorrect={false} autoComplete="off" />
      <Text style={T.doux}>{tr('Colle le lien ou le code que tu as reçu.')}</Text>
    </View>
  );
}

/** Dans les réglages des comptes de modération : l'invitation à partager. Rien une fois l'inscription ouverte à tous. */
export function MonInvitation() {
  const { T } = useLook();
  const [all, setAll] = useState<Invited | null>(null), [say, , run] = useSay();
  const load = async (method: 'GET' | 'POST') => setAll(await api<Invited>(method, '/moderation/invitation'));
  useEffect(() => { void load('GET').catch(() => {}); }, []);
  if (!all?.invitation) return null;
  const { invitation: mine, codes } = all;
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Inviter mes proches')}</Text>
      <Text selectable style={[T.p, { fontFamily: F.gras, fontSize: 24, lineHeight: 32, letterSpacing: 4 }]}>{mine.code}</Text>
      <Text style={T.doux}>{tr`Ce code ne périme pas et reste le même à chaque nouvelle version. Comptes créés : ${mine.accounts} sur ${mine.max}.`}</Text>
      <Text style={T.doux}>{tr`Demandes de code des sept derniers jours : ${codes.code} parties, ${codes.sans} sans invitation, ${codes.panne} en panne.`}</Text>
      <Button label={tr('Partager l\'invitation')} onPress={() => Share.share({ message: inviteText(mine) }).catch(() => {})} />
      <Confirm key={mine.code} label={tr('Changer de code')} sure={tr('Couper l\'ancien code et son lien ?')} act={() => run(() => load('POST'))} />
      <Status say={say} />
    </View>
  );
}
