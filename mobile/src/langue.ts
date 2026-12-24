import { I18nManager, Platform, Settings } from 'react-native';

// À charger avant tout le reste : les textes sont choisis une fois, au démarrage (core/langue.ts).
// iPhone : langue réglée pour l'app, sinon première langue du téléphone. EXPO_PUBLIC_LANGUE fixe celle des essais.
const ios = () => (Settings.get('AppleLanguages') as string[] | undefined)?.[0];
(globalThis as { BO_LANGUE?: string }).BO_LANGUE = process.env.EXPO_PUBLIC_LANGUE || (Platform.OS === 'ios' ? ios() : I18nManager.getConstants().localeIdentifier) || 'fr';
