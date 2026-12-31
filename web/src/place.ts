/** La place va à ce qu'on utilise : la carte s'élargit quand on la déplace, la feuille quand on y lit ou qu'on y écrit. */
export type Place = 'carte' | 'fiche' | 'lecture';

/** `sheet(p)` : place voulue par ce que montre la feuille. La carte la reprend dès qu'on la déplace ou qu'on zoome. */
export function shareRoom(main: HTMLElement, map: HTMLElement, panel: HTMLElement): { sheet(p: Exclude<Place, 'carte'>, now?: boolean): void } {
  let wanted: Place = 'fiche';
  const set = (p: Place) => { if (main.dataset.place !== p) main.dataset.place = p; };
  set('carte');
  let from: { x: number; y: number } | null = null;
  map.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
  map.addEventListener('pointermove', (e) => { if (from && e.buttons && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) set('carte'); });
  map.addEventListener('wheel', () => set('carte'), { passive: true });
  const back = () => set(wanted);
  // Les champs, la liste qu'on fait défiler, un clic sur la feuille.
  panel.addEventListener('focusin', (e) => { if ((e.target as Element).matches('input, select, textarea')) back(); });
  panel.addEventListener('wheel', back, { passive: true });
  panel.addEventListener('click', back);
  return { sheet(p, now = true) { wanted = p; if (now) set(p); } };
}
