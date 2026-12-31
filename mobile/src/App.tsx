import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { DefaultTheme, getStateFromPath, NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { refreshMap, refreshMine } from './carte';
import { Accueil, welcomed } from './ecrans/Accueil';
import { Bouteille } from './ecrans/Bouteille';
import { Brouillon, Ecrire } from './ecrans/Ecrire';
import { Carte } from './ecrans/Carte';
import { Itineraire } from './ecrans/Itineraire';
import { Parcours } from './ecrans/Parcours';
import { Texte } from './ecrans/Texte';
import { Connexion } from './ecrans/Connexion';
import { LettrePrivee } from './ecrans/LettrePrivee';
import { Mienne } from './ecrans/Mienne';
import { Carnet } from './ecrans/Carnet';
import { Reglages } from './ecrans/Reglages';
import { startSending, waiting } from './envoi';
import { nav, type Pages, type Props, type Tabs } from './nav';
import { passages, words } from './passages';
import { freshNews, joinPush } from './nouvelles';
import { onChange, session } from './stock';
import { registerWake, watchAround } from './taches';
import { C, F, Icone, Lisere, useStock, useLook } from './ui';
import { tr } from '../../core/langue.ts';
import { OLD_SITE_URL, SITE_URL } from '../../core/liens.ts';

const Tab = createBottomTabNavigator<Tabs>();
const Stack = createNativeStackNavigator<Pages>();

const ICONES = { carte: 'carte', ecrire: 'miennes', carnet: 'passeport' } as const;
/** Barre d'onglets : papier, pastille jaune derrière l'icône de la page ouverte, liseré au-dessus. */
function Barre({ state, descriptors, navigation }: BottomTabBarProps) {
  const { P } = useLook(), inset = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: P.fond }}>
      <Lisere />
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingTop: 6, paddingBottom: Math.max(6, inset.bottom - 8) }}>
        {state.routes.map((r, i) => {
          const on = state.index === i, { title, tabBarBadge: news } = descriptors[r.key].options;
          const go = () => { const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true }); if (!on && !e.defaultPrevented) navigation.navigate(r.name, r.params); };
          return <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={news ? `${title}, ${news}` : title} onPress={go} style={{ flex: 1, minHeight: 50, alignItems: 'center', gap: 1 }}>
            <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? P.plein : 'transparent' }}><Icone name={ICONES[r.name as keyof Tabs]} color={on ? P.surPlein : P.encre} size={22} />
              {news ? <View style={{ position: 'absolute', top: -2, right: 6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: P.choisi }}><Text allowFontScaling={false} style={{ fontFamily: F.gras, fontSize: 12, lineHeight: 15, color: P.fond }}>{news}</Text></View> : null}</View>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: on ? F.gras : F.texte, fontSize: 14, color: P.encre }}>{title}</Text>
          </Pressable>;
        })}
      </View>
    </View>
  );
}

function Onglets({ navigation }: Props<'onglets'>) {
  useStock();
  const [seen, setSeen] = useState(welcomed);
  const left = waiting().length + passages().length + words().length + Object.keys(freshNews()).length;
  if (!seen) return <Accueil done={(screen) => { navigation.navigate('onglets', { screen }); setSeen(true); }} />;
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }} tabBar={(p) => <Barre {...p} />}>
      <Tab.Screen name="carte" component={Carte} options={{ title: tr('Carte') }} />
      <Tab.Screen name="ecrire" component={Ecrire} options={{ title: tr('Jeter') }} />
      <Tab.Screen name="carnet" component={Carnet} options={{ title: tr('Carnet'), tabBarBadge: left || undefined }} />
    </Tab.Navigator>
  );
}

/** L'accueil de la première ouverture, revu depuis les réglages. */
const Presentation = ({ navigation }: Props<'presentation'>) => <Accueil done={(screen) => navigation.popTo('onglets', { screen })} />;

const linking: LinkingOptions<Pages> = {
  prefixes: ['bouteilleocean://', SITE_URL, OLD_SITE_URL],
  config: { initialRouteName: 'onglets', screens: {
    onglets: { screens: { carte: 'carte', ecrire: 'ecrire', carnet: 'carnet/:part?' } },
    bouteille: 'carte/:id', brouillon: 'ecrire/:id', lettre: 'b/:secret', reglages: 'reglages', connexion: 'connexion', confidentialite: 'confidentialite', conditions: 'conditions', mentions: 'mentions-legales',
  } },
  // Les adresses du site restent les mêmes : ses deux pages sont les deux parties du carnet.
  getStateFromPath: (path, options) => getStateFromPath(path.replace(/^\/?mes-(?:capsules|bouteilles)(?=$|[/?#])/, '/carnet/jetees').replace(/^\/?passeport(?=$|[/?#])/, '/carnet/trouvees'), options),
};

/** Ouvre la page annoncée par une notification touchée. */
function follow(r: Notifications.NotificationResponse | null): void {
  const d = r?.notification.request.content.data as { page?: string; id?: string } | undefined;
  if (!d?.page || !nav.isReady()) return;
  if (d.page === 'mienne' && d.id) nav.navigate('mienne', { id: d.id });
  else if (d.page === 'bouteille' && d.id) nav.navigate('bouteille', { id: d.id });
  else nav.navigate('onglets', { screen: 'carnet', params: { part: 'jetees' } });
  Notifications.clearLastNotificationResponse();
}

export function App() {
  const { P, sombre } = useLook();
  useEffect(() => {
    void registerWake().catch(() => {});
    // Les alertes suivent la carte la plus récente à chaque ouverture.
    void refreshMap().catch(() => {}).then(watchAround).catch(() => {});
    const stop = startSending(() => { void refreshMap().then(watchAround).catch(() => {}); }), tap = Notifications.addNotificationResponseReceivedListener(follow);
    // Prévenu pendant que l'app est ouverte : « Carnet » se met à jour aussitôt.
    const got = Notifications.addNotificationReceivedListener((n) => { if ((n.request.content.data as { page?: string } | null)?.page === 'mienne') void refreshMine().catch(() => {}); });
    let known = session.get();
    void joinPush();
    const joined = onChange(() => { const now = session.get(); if (now !== known) { known = now; void joinPush(); } });
    return () => { stop(); tap.remove(); got.remove(); joined(); };
  }, []);
  const theme = useMemo(() => ({ ...DefaultTheme, dark: sombre, colors: { ...DefaultTheme.colors, primary: P.titre, background: P.fond, card: P.barre, text: P.encre, border: P.trait } }), [P, sombre]);
  return (
    <SafeAreaProvider>
      {/* L'heure et la batterie sont toujours sur l'océan ou sur le bleu. */}
      <StatusBar style="light" />
      <NavigationContainer ref={nav} theme={theme} linking={linking} onReady={() => follow(Notifications.getLastNotificationResponse())}>
        <Stack.Navigator screenOptions={{ headerTintColor: C.blanc, headerStyle: { backgroundColor: P.barre }, headerShadowVisible: false, headerTitleStyle: { fontFamily: F.gras, fontSize: 19, color: C.clair }, headerBackButtonDisplayMode: 'minimal' }}>
          <Stack.Screen name="onglets" component={Onglets} options={{ headerShown: false, title: tr('Accueil') }} />
          <Stack.Screen name="bouteille" component={Bouteille} options={{ title: tr('Capsule'), headerTitle: '' }} />
          <Stack.Screen name="itineraire" component={Itineraire} options={{ title: tr('Itinéraire') }} />
          <Stack.Screen name="lettre" component={LettrePrivee} options={{ title: tr('Une capsule pour toi') }} />
          <Stack.Screen name="mienne" component={Mienne} options={{ title: tr('Ma capsule') }} />
          <Stack.Screen name="brouillon" component={Brouillon} options={{ title: tr('Brouillon') }} />
          <Stack.Screen name="parcours" component={Parcours} options={{ title: tr('Mon parcours') }} />
          <Stack.Screen name="connexion" component={Connexion} options={{ title: tr('Connexion'), presentation: 'modal' }} />
          <Stack.Screen name="presentation" component={Presentation} options={{ headerShown: false, title: tr('Comment ça marche') }} />
          <Stack.Screen name="reglages" component={Reglages} options={{ title: tr('Réglages') }} />
          <Stack.Screen name="confidentialite" component={Texte} options={{ title: tr('Confidentialité') }} />
          <Stack.Screen name="conditions" component={Texte} options={{ title: tr('Conditions') }} />
          <Stack.Screen name="mentions" component={Texte} options={{ title: tr('Mentions légales') }} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
