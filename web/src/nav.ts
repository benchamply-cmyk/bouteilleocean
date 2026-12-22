let render = () => {};
export const setRouter = (f: () => void) => { render = f; };
/** Change de page sans recharger. Seules les adresses du site sont acceptées. */
export function go(path: string) {
  const url = new URL(path, location.origin);
  history.pushState(null, '', url.origin === location.origin ? url.pathname + url.search : '/carte');
  render();
}
