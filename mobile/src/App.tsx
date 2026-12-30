import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer, useIsFocused, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { refreshMap } from './carte';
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
import { Miennes } from './ecrans/Miennes';
import { Passeport } from './ecrans/Passeport';
import { Reglages } from './ecrans/Reglages';
import { startSending, waiting } from './envoi';
import { nav, type Pages, type Props, type Tabs } from './nav';
import { passages, words } from './passages';
import { freshNews } from './nouvelles';
import { session } from './stock';
import { registerWake, watchAround } from './taches';
import { C, F, useStock } from './ui';
import { ICONS } from '../../core/affiche.ts';
import { tr } from '../../core/langue.ts';

const Tab = createBottomTabNavigator<Tabs>();
const Stack = createNativeStackNavigator<Pages>();

const icon = (name: keyof Tabs) => ({ color, size }: { color: string; size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Path d={ICONS[name].path} />{ICONS[name].ring ? <Circle cx={12} cy={ICONS[name].ring[0]} r={ICONS[name].ring[1]} /> : null}
  </Svg>
);

/** Barre du haut, comme sur le site : « Connexion » tant que personne n'est connecté, puis « Mes bouteilles » une fois le code accepté. */
function Entree() {
  const inset = useSafeAreaInsets(), focused = useIsFocused();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: inset.top, paddingLeft: 20, backgroundColor: C.nuit }}>
      {focused ? <StatusBar style="light" /> : null}
      <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: F.titre, fontSize: 17, letterSpacing: -0.8, color: C.blanc }}>{tr('Bouteille Ocean')}</Text>
      <Pressable accessibilityRole="button" onPress={() => { nav.navigate('onglets', { screen: 'miennes' }); nav.navigate('connexion'); }} hitSlop={6} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', marginVertical: 8, marginRight: 14, paddingHorizontal: 18, backgroundColor: C.jaune, opacity: pressed ? 0.75 : 1 })}>
        <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: F.gras, fontSize: 18, color: C.nuit }}>{tr('Connexion')}</Text>
      </Pressable>
    </View>
  );
}

function Onglets({ navigation }: Props<'onglets'>) {
  useStock();
  const [seen, setSeen] = useState(welcomed);
  const left = waiting().length + passages().length + words().length + Object.keys(freshNews()).length;
  const inset = useSafeAreaInsets(), signedOut = !session.get();
  if (!seen) return <Accueil done={(screen) => { navigation.navigate('onglets', { screen }); setSeen(true); }} />;
  // Les écrans restent en place quand la barre du haut disparaît, une fois connecté.
  return (
    <View style={{ flex: 1 }}>
      {signedOut ? <Entree /> : null}
      <SafeAreaInsetsContext.Provider value={signedOut ? { ...inset, top: 0 } : inset}>
        <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: C.jaune, tabBarInactiveTintColor: C.blanc, tabBarLabelStyle: { fontFamily: F.gras, fontSize: 11 }, tabBarStyle: { backgroundColor: C.nuit, borderTopWidth: 0 } }}>
          <Tab.Screen name="carte" component={Carte} options={{ title: tr('Carte'), tabBarIcon: icon('carte') }} />
          <Tab.Screen name="ecrire" component={Ecrire} options={{ title: tr('Écrire'), tabBarIcon: icon('ecrire') }} />
          <Tab.Screen name="miennes" component={Miennes} options={{ title: tr('Mes bouteilles'), tabBarIcon: icon('miennes'), tabBarBadge: left || undefined, tabBarBadgeStyle: { backgroundColor: C.jaune, color: C.nuit } }} />
          <Tab.Screen name="passeport" component={Passeport} options={{ title: tr('Carnet de bord'), tabBarIcon: icon('passeport') }} />
        </Tab.Navigator>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

/** L'accueil de la première ouverture, revu depuis les réglages. */
const Presentation = ({ navigation }: Props<'presentation'>) => <Accueil done={(screen) => navigation.popTo('onglets', { screen })} />;

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: C.nuit, background: C.jaune, card: C.jaune, text: C.nuit, border: C.trait } };
const linking: LinkingOptions<Pages> = {
  prefixes: ['bouteilleocean://', 'https://bouteilleocean.com'],
  config: { initialRouteName: 'onglets', screens: {
    onglets: { screens: { carte: 'carte', ecrire: 'ecrire', miennes: 'mes-bouteilles', passeport: 'passeport' } },
    bouteille: 'carte/:id', brouillon: 'ecrire/:id', lettre: 'b/:secret', reglages: 'reglages', connexion: 'connexion', confidentialite: 'confidentialite', conditions: 'conditions', mentions: 'mentions-legales',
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
          <Stack.Screen name="itineraire" component={Itineraire} options={{ title: tr('Itinéraire') }} />
          <Stack.Screen name="lettre" component={LettrePrivee} options={{ title: tr('Une bouteille pour toi') }} />
          <Stack.Screen name="mienne" component={Mienne} options={{ title: tr('Ma bouteille') }} />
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
