import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { EN } from '../core/anglais.ts';
import { LANG, tr, trServer } from '../core/langue.ts';

const files = ['core', 'web/src', 'mobile/src', 'mobile/src/ecrans'].flatMap((d) => readdirSync(d).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));

/** Textes passés à tr, avec {0} à la place de chaque valeur, imbriquée ou non. */
function keys(code: string): string[] {
  const out = [...code.matchAll(/\btr\((['"])((?:\\.|(?!\1).)*)\1\)/g)].map((m) => m[2].replace(/\\n/g, '\n').replace(/\\u([0-9a-f]{4})/g, (_, c) => String.fromCharCode(parseInt(c, 16))).replace(/\\(.)/g, '$1'));
  for (const m of code.matchAll(/\btr`/g)) {
    let key = '', n = 0, i = m.index + 3;
    while (code[i] !== '`') {
      if (code[i] !== '$' || code[i + 1] !== '{') { key += code[i++]; continue; }
      key += `{${n++}}`;
      let depth = 1, quote = ''; i += 2;
      for (; depth; i++) {
        const c = code[i];
        if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; } else if (c === '\'' || c === '`') quote = c; else if (c === '{') depth++; else if (c === '}') depth--;
      }
    }
    out.push(key);
  }
  return out;
}

test('chaque texte du site et de l\'app existe en anglais', () => {
  const all = files.filter((f) => f !== 'core/langue.ts').flatMap((f) => keys(readFileSync(f, 'utf8')));
  assert.ok(all.length > 600);
  assert.deepEqual([...new Set(all.filter((k) => !(k in EN)))], []);
});

test('aucun texte de l\'app n\'oublie la traduction', () => {
  const left = files.filter((f) => f.endsWith('.tsx')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\b(?:label|empty|title|text|placeholder|sure|accessibilityLabel)="([^"]*[a-zà-ÿ]{2}[^"]*)"|<Text[^>]*>(?:\{[^{}]*\})?([^<>{}`]*[a-zà-ÿ]{3}[^<>{}`]*)</g)].map((m) => `${f} : ${m[1] ?? m[2]}`)).filter((t) => !t.includes('https:'));
  assert.deepEqual(left, []);
});

test('l\'anglais n\'invente aucune valeur et garde les espaces du bord', () => {
  for (const [fr, en] of Object.entries(EN)) {
    for (const hole of en.match(/\{\d\}/g) ?? []) assert.ok(fr.includes(hole), fr);
    assert.deepEqual([fr.startsWith(' '), fr.endsWith(' ')], [en.startsWith(' '), en.endsWith(' ')], fr);
  }
});

test('valeurs insérées sans être traduites, messages du serveur compris', () => {
  assert.equal(LANG, 'fr');
  assert.equal(tr`Par ${'{0} Carte'}`, 'Par {0} Carte');
  assert.equal(trServer('Code faux ou expiré.', 'en'), 'Wrong or expired code.');
  assert.equal(trServer('Tu es encore à 2,4 km de la bouteille.', 'en'), 'You are still 2,4 km away from the bottle.');
  assert.equal(trServer('Message inconnu', 'en'), 'Message inconnu');
});
