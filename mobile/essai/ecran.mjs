// Résume l'écran décrit par « maestro hierarchy » : les textes visibles, un par ligne. Usage : node ecran.mjs <fichier>
import { readFileSync } from 'node:fs';

const raw = readFileSync(process.argv[2], 'utf8'), lines = new Set();
const walk = ({ attributes: a = {}, children = [] }) => {
  const t = [a.accessibilityText, a.text, a.value].filter(Boolean).join(' | ');
  if (t) lines.add(`   ${t.slice(0, 200)}`);
  children.forEach(walk);
};
walk(JSON.parse(raw.slice(raw.indexOf('{'))));
console.log([...lines].join('\n'));
