import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { refreshMap } from './carte';
import { Accueil, welcomed } from './ecrans/Accueil';
import { Bouteille } from './ecrans/Bouteille';
import { Brouillon, Ecrire } from './ecrans/Ecrire';
import { Carte } from './ecrans/Carte';
import { Parcours } from './ecrans/Parcours';
import { Texte } from './ecrans/Texte';
import { Connexion } from './ecrans/Connexion';
import { LettrePrivee } from './ecrans/LettrePrivee';
import { Mienne } from './ecrans/Mienne';
import { Miennes } from './ecrans/Miennes';
import { Passeport } from './ecrans/Passeport';
import { Reglages } from './ecrans/Reglages';
import { startSending, waiting } from './envoi';
import { nav, type Pages, type Props, type Tabs } from './nav';
import { passages, words } from './passages';
import { freshNews } from './nouvelles';
import { registerWake, watchAround } from './taches';
import { C, F, useStock } from './ui';
import { tr } from '../../core/langue.ts';

const Tab = createBottomTabNavigator<Tabs>();
const Stack = createNativeStackNavigator<Pages>();

const ICONS: Record<keyof Tabs, string> = {
  carte: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z',
  ecrire: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20zM14.5 6l3.5 3.5',
  miennes: 'M10 3h4v4.5c0 1.5 3 2.5 3 6V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-5.5c0-3.5 3-4.5 3-6zM10 15h4',
  passeport: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 17.5h6',
};
const icon = (name: keyof Tabs) => ({ color, size }: { color: string; size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Path d={ICONS[name]} />{name === 'carte' ? <Circle cx={12} cy={9.5} r={2.4} /> : name === 'passeport' ? <Circle cx={12} cy={10} r={3.4} /> : null}
  </Svg>
);

function Onglets({ navigation }: Props<'onglets'>) {
  useStock();
  const [seen, setSeen] = useState(welcomed);
  const left = waiting().length + passages().length + words().length + Object.keys(freshNews()).length;
  if (!seen) return <Accueil done={(screen) => { navigation.navigate('onglets', { screen }); setSeen(true); }} />;
  return (
    <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: C.jaune, tabBarInactiveTintColor: C.blanc, tabBarLabelStyle: { fontFamily: F.gras, fontSize: 11 }, tabBarStyle: { backgroundColor: C.nuit, borderTopWidth: 0 } }}>
      <Tab.Screen name="carte" component={Carte} options={{ title: tr('Carte'), tabBarIcon: icon('carte') }} />
      <Tab.Screen name="ecrire" component={Ecrire} options={{ title: tr('Écrire'), tabBarIcon: icon('ecrire') }} />
      <Tab.Screen name="miennes" component={Miennes} options={{ title: tr('Mes bouteilles'), tabBarIcon: icon('miennes'), tabBarBadge: left || undefined, tabBarBadgeStyle: { backgroundColor: C.jaune, color: C.nuit } }} />
      <Tab.Screen name="passeport" component={Passeport} options={{ title: tr('Carnet de bord'), tabBarIcon: icon('passeport') }} />
    </Tab.Navigator>
  );
}

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: C.nuit, background: C.jaune, card: C.jaune, text: C.nuit, border: C.trait } };
const linking: LinkingOptions<Pages> = {
  prefixes: ['bouteilleocean://', 'https://bouteilleocean.com'],
  config: { initialRouteName: 'onglets', screens: {
    onglets: { screens: { carte: 'carte', ecrire: 'ecrire', miennes: 'mes-bouteilles', passeport: 'passeport' } },
    bouteille: 'carte/:id', lettre: 'b/:secret', reglages: 'reglages', connexion: 'connexion', confidentialite: 'confidentialite', conditions: 'conditions', mentions: 'mentions-legales',
  } },
};

/** Ouvre la page annoncée par une notification touchée. */
function follow(r: Notifications.NotificationResponse | null): void {
  const d = r?.notification.request.content.data as { page?: string; id?: string } | undefined;
  if (!d?.page || !nav.isReady()) return;
  if (d.page === 'mienne' && d.id) nav.navigate('mienne', { id: d.id });
  else if (d.page === 'bouteille' && d.id) nav.navigate('bouteille', { id: d.id });
  else nav.navigate('onglets', { screen: 'miennes' });
  Notifications.clearLastNotificationResponse();
}

export function App() {
  useEffect(() => {
    void registerWake().catch(() => {});
    // Les alertes suivent la carte la plus récente à chaque ouverture.
    void refreshMap().catch(() => {}).then(watchAround).catch(() => {});
    const stop = startSending(() => { void refreshMap().then(watchAround).catch(() => {}); }), tap = Notifications.addNotificationResponseReceivedListener(follow);
    return () => { stop(); tap.remove(); };
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <NavigationContainer ref={nav} theme={theme} linking={linking} onReady={() => follow(Notifications.getLastNotificationResponse())}>
        <Stack.Navigator screenOptions={{ headerTintColor: C.nuit, headerStyle: { backgroundColor: C.jaune }, headerShadowVisible: false, headerTitleStyle: { fontFamily: F.gras, fontSize: 17, color: C.nuit }, headerBackButtonDisplayMode: 'minimal' }}>
          <Stack.Screen name="onglets" component={Onglets} options={{ headerShown: false, title: tr('Accueil') }} />
          <Stack.Screen name="bouteille" component={Bouteille} options={{ title: tr('Bouteille') }} />
          <Stack.Screen name="lettre" component={LettrePrivee} options={{ title: tr('Une bouteille pour toi') }} />
          <Stack.Screen name="mienne" component={Mienne} options={{ title: tr('Ma bouteille') }} />
          <Stack.Screen name="brouillon" component={Brouillon} options={{ title: tr('Brouillon') }} />
          <Stack.Screen name="parcours" component={Parcours} options={{ title: tr('Mon parcours') }} />
          <Stack.Screen name="connexion" component={Connexion} options={{ title: tr('Connexion'), presentation: 'modal' }} />
          <Stack.Screen name="reglages" component={Reglages} options={{ title: tr('Réglages') }} />
          <Stack.Screen name="confidentialite" component={Texte} options={{ title: tr('Confidentialité') }} />
          <Stack.Screen name="conditions" component={Texte} options={{ title: tr('Conditions') }} />
          <Stack.Screen name="mentions" component={Texte} options={{ title: tr('Mentions légales') }} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
