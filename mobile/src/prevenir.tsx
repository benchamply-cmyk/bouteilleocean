// Proposé juste après avoir jeté une bouteille : le moment où l'on veut savoir si quelqu'un la trouve.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from './api';
import { newsOn, setNewsOn } from './nouvelles';
import { load, save, session } from './stock';
import { allowNotifications } from './taches';
import { Button, Link, S, Status, useLook, useSay } from './ui';
import { tr } from '../../core/langue.ts';

const ASKED = 'nouvelles-proposees';

export function Prevenir() {
  const { T } = useLook(), [hidden, setHidden] = useState(() => newsOn() || load(ASKED, false)), [say, setSay, run] = useSay(), [mail, setMail] = useState(false);
  // Un compte créé avec un téléphone n'a pas d'adresse.
  useEffect(() => { if (!hidden && session.get()) api<{ email: string }>('GET', '/me').then((m) => setMail(m.email.includes('@'))).catch(() => {}); }, []);
  if (hidden && !say) return null;
  const done = () => { save(ASKED, true); setHidden(true); };
  const noted = () => { done(); setSay({ text: tr('C\'est noté. Tu peux changer d\'avis dans les réglages.') }); };
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Être prévenu')}</Text>
      {hidden ? null : <>
        <Text style={T.p}>{tr('Une notification quand quelqu\'un ouvre une de tes bouteilles, ou te répond.')}</Text>
        <Button label={tr('Me prévenir')} onPress={() => run(async () => { await allowNotifications(); setNewsOn(true); noted(); })} />
        <View style={[S.ligne, { flexWrap: 'wrap', gap: 22 }]}>
          {mail ? <Link label={tr('Plutôt par e-mail')} onPress={() => run(async () => { await api('PATCH', '/me', { mail_news: true }); noted(); })} /> : null}
          <Link label={tr('Non merci')} onPress={done} />
        </View>
      </>}
      <Status say={say} />
    </View>
  );
}
