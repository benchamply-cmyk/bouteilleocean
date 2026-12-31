/** Globe de l'accueil dans l'app : celui du site, avec ses fichiers donnés par l'app au lieu du réseau. Page construite par scripts/carte-app.mjs. */
import { spin } from './terre.ts';

const FILES = (window as unknown as { BO_FICHIERS: Record<'terre' | 'italique' | 'capitales', string> }).BO_FICHIERS;
const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const font = async (family: string, text: string, style: string) => { document.fonts.add(await new FontFace(family, bytes(text), { style }).load()); };
void Promise.all([font('IM Fell English', FILES.italique, 'italic'), font('IM Fell English SC', FILES.capitales, 'normal')])
  .then(() => spin(document.getElementById('globe')!, new Blob([bytes(FILES.terre)], { type: 'image/webp' })))
  .catch(() => { /* sans image ou sans 3D, l'océan de la page suffit */ });
