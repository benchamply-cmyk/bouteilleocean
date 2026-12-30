import { createNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type Part = 'trouvees' | 'jetees';
export type Tabs = { carte: undefined; ecrire: undefined; /** Ce que j'ai trouvé, ou ce que j'ai jeté. */ carnet: { part?: Part } | undefined };
export type Pages = {
  onglets: NavigatorScreenParams<Tabs> | undefined;
  /** Une bouteille de la carte, à trouver ou à relire. */
  bouteille: { id: string };
  /** Chemin jusqu'à une bouteille de la carte. */
  itineraire: { id: string };
  /** Une bouteille reçue par lien privé. */
  lettre: { secret: string };
  /** Une de mes bouteilles, déjà jetée. */
  mienne: { id: string; just?: boolean };
  brouillon: { id: string };
  /** Un de mes parcours, retrouvé par n'importe laquelle de ses étapes. */
  parcours: { id: string };
  /** `code` : commencer par le code reçu par e-mail, pour choisir un mot de passe. */
  connexion: { code?: boolean } | undefined;
  /** L'accueil, revu depuis les réglages. */
  presentation: undefined;
  reglages: undefined;
  confidentialite: undefined;
  conditions: undefined;
  mentions: undefined;
};
export type Props<K extends keyof Pages> = NativeStackScreenProps<Pages, K>;

declare global { namespace ReactNavigation { interface RootParamList extends Pages {} } }

/** Pour ouvrir une page depuis une notification, hors d'un écran. */
export const nav = createNavigationContainerRef<Pages>();
