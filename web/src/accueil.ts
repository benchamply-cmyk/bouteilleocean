import { session } from './session.ts';

/** Langue choisie à la main : le site la lit sur l'appareil, et Netlify dans ce cookie pour choisir la page d'accueil. */
export function keepLang(lang: string): void {
  try { localStorage.setItem('langue', lang); } catch { /* stockage refusé : le cookie suffit à l'accueil */ }
  document.cookie = `nf_lang=${lang}; path=/; max-age=31536000; SameSite=Lax; Secure`;
}
// Page d'accueil : le lien vers l'autre langue retient ce choix avant de s'ouvrir.
document.querySelector<HTMLAnchorElement>('a[data-langue]')?.addEventListener('click', (e) => keepLang((e.currentTarget as HTMLElement).dataset.langue!));
// Page d'accueil : une personne déjà connectée y trouve ses bouteilles à la place de « Connexion ».
try {
  const member = session.get() !== null;
  document.querySelectorAll<HTMLAnchorElement>('a[data-membre]').forEach((a) => { a.hidden = (a.dataset.membre === 'oui') !== member; });
} catch { /* stockage refusé : « Connexion » reste */ }
