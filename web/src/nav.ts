let render = () => {};
/** Ce que la page ouverte sait faire d'un retour en arrière sans être refaite. */
let inside: ((path: string) => boolean) | null = null;
export const onBack = (f: (path: string) => boolean): void => { inside = f; };
/** Redessine la page ouverte. */
export const again = (): void => { inside = null; render(); };
export const setRouter = (f: () => void) => { render = f; };
/** Flèche retour ou suivante du navigateur. */
export const back = (): void => { if (!inside?.(location.pathname)) again(); };
/** Note une adresse dans l'historique. La même deux fois de suite n'y figure qu'une fois : la flèche retour semblerait sans effet. */
export const visit = (url: string): void => history[new URL(url, location.href).href === location.href ? 'replaceState' : 'pushState'](null, '', url);
/** Change de page sans recharger. Seules les adresses du site sont acceptées. */
export function go(path: string) {
  const url = new URL(path, location.origin), to = url.origin === location.origin ? url.pathname + url.search : '/carte';
  // Une fois connecté, revenir en arrière ne ramène pas au formulaire de connexion.
  if (location.pathname === '/connexion') history.replaceState(null, '', to); else visit(to);
  again();
}
