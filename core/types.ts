/** Échanges avec l'API, partagés par le site et l'app mobile. */
import type { Point } from './geo.ts';

export type Place = 'exacte' | 'quartier' | 'region';
/** Élément visible avant l'ouverture. Absent de la liste : caché. cover : la photo du lieu. spot, city : son nom et sa ville. */
export type Shown = 'title' | 'from' | 'body' | 'cover' | 'spot' | 'city';
/** Passage du message. Reçu d'une bouteille encore fermée, un passage caché n'a pas de texte. */
export type Part = { text: string; hidden: boolean };
export type Kind = 'photo' | 'voix' | 'video';
/** Fichier choisi sur l'appareil, envoyé plus tard. */
export type Attached = { id: string; kind: Kind; size: number; /** Photo du lieu, montrée sur la carte. */ cover?: boolean };
/** Fiche du lieu, telle que cette personne peut la voir. Absente des copies gardées par une version plus ancienne. */
export type Spot = { spot?: string; city?: string; cover?: string | null };
export type FileView = { id: string; kind: Kind; mime: string; url: string };
export type PublicBottle = Point & Spot & {
  once: boolean; expires_at: string | null; hints: number; contents: Partial<Record<Kind, number>>;
  id: string; num: number; title: string; from: string; preview: string; body: string; found: number;
  place: Place; thrown_at: string; arrives_at: string; /** Départ ou étape d'un parcours. */ parcours?: boolean;
  /** Distance d'ouverture en mètres, absente des copies plus anciennes : voir reachOf. */ reach?: number;
  /** Message en passages visibles ou cachés, et fichiers visibles avant l'ouverture. Absents d'une bouteille ou d'une copie plus ancienne : voir closedText. */
  parts?: Part[] | null; files?: FileView[]; phrase?: Phrase | null;
};
export type Opened = Point & Spot & Look & { phrase?: Phrase | null; id: string; signed: boolean; next: PublicBottle[]; files: FileView[]; num: number; /** Absents d'un serveur ou d'une copie plus anciens. */ relay?: boolean; legs?: Leg[]; /** Ouverte sans être sur place. */ far?: boolean; title: string; body: string; from: string; thrown_at: string; receipt: string };
/** Message d'avant, dans une bouteille qui a voyagé. */
export type Leg = { num: number; title: string; body: string; from: string; thrown_at: string; files: FileView[] };
export type Hint = { m: number; text: string };
/** Phrase floue qui se dévoile en approchant, dès `m` mètres du bord de la zone montrée, par lettres ou par mots. */
export type By = 'lettres' | 'mots';
export type Phrase = { text: string; m: number; by: By };
/** Papier de la lettre, et mouvement de son texte à l'ouverture. Absents d'une copie plus ancienne : voir core/papier.ts. */
export type Paper = 'feuille' | 'affiche' | 'main' | 'nuit';
export type Motion = 'pose' | 'mots' | 'maree';
/** Carte des environs d'une bouteille privée à trouver, gardée sans réseau : son rayon en mètres, et ce qu'elle montre en plus de l'eau. */
export type GuideShow = 'chemins' | 'batiments' | 'noms';
export type Guide = { r: number; show: GuideShow[] };
export type Look = { paper?: Paper; motion?: Motion };
export type Draft = {
  id: string; title: string; body: string; preview: string; shown: Shown[]; recipient: string;
  lat: number | null; lon: number | null; visibility: 'publique' | 'privee' | null; /** Null : pas encore choisie. */ place: Place | null; once: boolean; hints: Hint[]; after_id: string; media: Attached[];
  /** Visible aussi sur Google : recherche et Google Earth. */ google: boolean; /** Distance d'ouverture, en mètres. */ reach: number;
  /** Le message, découpé. Null : brouillon d'avant ce choix. */ parts: Part[] | null; /** Fichiers visibles avant l'ouverture. */ files_shown: string[];
  /** Bouteille privée qui s'ouvre seulement sur place. */ onsite: boolean;
  /** Qui la trouve peut la rejeter ailleurs, avec un mot de plus. */ relay: boolean;
  phrase: Phrase | null; paper: Paper; motion: Motion; /** Absent d'un brouillon plus ancien : voir GUIDE dans core/plan.ts. */ guide?: Guide;
  /** Nom du lieu et ville, écrits par l'auteur. */
  spot: string; city: string;
  /** Dates choisies par l'auteur ; null : tout de suite, ou jamais. */
  opens_at: string | null; expires_at: string | null;
};
export type MyBottle = Draft & {
  files?: FileView[]; cover?: FileView | null;
  num: number | null; found: number; /** Mots laissés par ceux qui l'ont trouvée. */ words?: number; /** Prolonge la bouteille d'une autre personne. */ follows?: boolean; /** Bouteilles de la carte qui prolongent celle-ci. */ trips?: string[]; opened_at?: string | null; /** Première fois que quelqu'un d'autre a ouvert le lien. */ received_at?: string | null; secret: string | null; suspended: boolean; motif?: string; held?: boolean;
  status: 'brouillon' | 'en_mer' | 'arrivee' | 'ouverte' | 'finie'; created_at: string; thrown_at: string | null; arrives_at: string | null;
};
export type Letter = Point & Spot & Look & {
  /** a_ouvrir : arrivée, mais elle s'ouvre seulement sur place. */ status: 'en_mer' | 'ouverte' | 'a_ouvrir';
  /** Ce qui s'en voit avant de l'ouvrir. Absent d'une bouteille d'avant ce choix : elle s'ouvre directement. */ card?: PublicBottle; num: number; from: string; to: string; place: Place;
  thrown_at: string; arrives_at: string; title?: string; body?: string; files?: FileView[];
};
/** Personne bloquée, avec le nom sous lequel on l'a connue. */
export type Block = { id: string; label: string; created_at: string };
export type Config = { contact: string; google_maps_key: string; beta: boolean; /** Itinéraire calculé par le serveur. Absent d'un serveur plus ancien. */ route?: boolean; /** Un voyage est publié : le menu le montre. */ voyage?: boolean };

/** Invitation à partager pendant la bêta, donnée aux seuls comptes de modération. */
export type Invite = { code: string; url: string; /** Comptes créés depuis ce code, et sa limite. */ accounts: number; max: number };
/** `codes` : demandes de code des sept derniers jours, sans aucune adresse. `sans` : il manquait l'invitation. */
export type Invited = { invitation: Invite; /** Lien TestFlight proposé une fois le compte créé, vide sans réglage. */ install: string; codes: { code: number; sans: number; panne: number } } | { invitation: null };

/** Réponse à une connexion, par code ou par mot de passe. */
export interface Entered { token: string; terms?: boolean; password?: boolean }
/** Réponse de /auth/simple : le compte s'ouvre (`created` s'il vient d'être créé), ou il manque quelque chose. */
export interface Need { need?: 'password' | 'code' | 'invitation'; created?: boolean }

/** Appareil connecté au compte. seen_at est au jour près ; null : connexion d'avant ce suivi. */
export interface Device { id: string; device: string; created_at: string | null; seen_at: string | null; current: boolean }
