// La clé de connexion vit dans un cookie que les scripts ne lisent pas. La page sait seulement si elle est connectée.
// La clé reste en mémoire de la page (KEY) tant que le cookie n'a pas été vérifié, ou s'il est refusé par le navigateur.
const KEY = 'session', MEMBER = 'membre';
export const session = {
  token: (): string | null => localStorage.getItem(KEY),
  get: (): string | null => localStorage.getItem(KEY) ?? (localStorage.getItem(MEMBER) === '1' ? 'cookie' : null),
  set: (t: string | null): void => {
    if (t) { localStorage.setItem(KEY, t); localStorage.removeItem(MEMBER); } else { localStorage.removeItem(KEY); localStorage.setItem(MEMBER, '0'); }
  },
  /** Le cookie porte la connexion : la page oublie la clé. */
  trust: (): void => { localStorage.setItem(MEMBER, '1'); localStorage.removeItem(KEY); },
  /** Rien n'est su : première visite, ou mémoire vidée par le navigateur (Safari, après sept jours d'usage sans passer par le site). */
  unknown: (): boolean => localStorage.getItem(KEY) === null && localStorage.getItem(MEMBER) === null,
};
