// Dessine une scène (image fixe ou vidéo) dans la page. Chargé par rendre.mjs, dans Chromium.
// Une scène : { fond, k, t, s, h, b, papier, apercu, carte, compte, lancer, ouvrir, liste, pied }
const JAUNE = '#FFD447', NUIT = '#063A4F', BLANC = '#FFFFFF';
const PHOTOS = { houle: '50% 60%', soir: '30% 50%', plage: '58% 50%', mer: '50% 50%' };
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const doux = (x) => 1 - (1 - borne(x)) ** 3;
const ressort = (x) => { const q = borne(x); return q === 1 ? 1 : 1 - Math.exp(-6 * q) * Math.cos(9 * q); };
const el = (cls, html = '', parent = document.body) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; parent.append(e); return e; };
// Ni ponctuation seule en début de ligne, ni nombre coupé.
const lier = (t) => t.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=\d{3}|km\b|ans\b)/g, '$1\u00a0').replace(/(^|\s)(\d) (?=bouteilles)/g, '$1$2\u00a0');
const mots = (t) => lier(t).split('\n').map((l) => l.split(' ').map((m) => `<span class="mot">${m}</span>`).join(' ')).join('<br>');
let S, W, H, anime = [];

window.monter = async (scene, w, h, marge) => {
  S = scene; W = w; H = h; anime = [];
  document.body.innerHTML = '';
  const clair = !S.photo && (S.fond === 'jaune' || S.fond === 'blanc'), photo = S.photo ? '50% 50%' : PHOTOS[S.fond];
  document.body.className = clair ? 'clair' : 'sombre';
  document.body.style.cssText = `width:${w}px;height:${h}px;background:${S.fond === 'jaune' ? JAUNE : S.fond === 'blanc' ? BLANC : NUIT}`;
  if (photo) {
    const f = el('photo'); f.style.backgroundImage = `url(${S.photo ?? IMAGES[S.fond]})`; f.style.backgroundPosition = S.cadre ?? photo;
    anime.push((t, d) => { f.style.transform = `scale(${1.04 + 0.07 * (t / d)})`; });
    el('voile');
  }
  if (S.carte) carte(S.carte);
  if (S.lancer) lancer();
  if (S.ouvrir) ouvrir(S.ouvrir);
  if (S.mer) mer(S.mer);
  if (S.b) for (const b of [S.b].flat()) bouteille(b);
  const zone = el('zone'); zone.style.cssText = `left:${marge.g}px;right:${marge.d}px;top:${marge.h}px;bottom:${marge.b}px`;
  if (S.bas) zone.style.justifyContent = 'flex-end';
  if (S.grand) document.body.classList.add('grand');
  if (S.milieuHaut) { zone.style.justifyContent = 'center'; zone.style.bottom = `${H * (S.mer?.vit ? 0.36 : 0.27)}px`; }
  if (S.milieu) zone.style.justifyContent = 'center';
  if (S.k) { const k = el('k', S.k, zone); anime.push((t) => { k.style.opacity = doux(t / 0.25); }); }
  if (S.compte) compte(S.compte, zone);
  if (S.t) {
    const t = el('t', mots(S.t), zone);
    const place = (h - marge.h - marge.b) * (S.h ?? (S.b || S.papier || S.apercu || S.liste || S.ouvrir ? 0.42 : 0.72)), large = w - marge.g - marge.d;
    let a = 40, z = S.max ?? 260;
    while (z - a > 1) { const m = (a + z) / 2; t.style.fontSize = `${m}px`; (t.scrollWidth <= large && t.scrollHeight <= place) ? a = m : z = m; }
    t.style.fontSize = `${Math.floor(a)}px`;
    const ms = [...t.querySelectorAll('.mot')], pas = Math.min(0.07, 0.6 / ms.length);
    // Première image d'une vidéo : le titre est déjà là, il fait l'accroche.
    if (S.vif) anime.push((x) => { t.style.transformOrigin = '0 0'; t.style.transform = `scale(${1 + 0.09 * (1 - doux(x / 0.35))})`; });
    else anime.push((x) => ms.forEach((m, i) => { const q = (x - i * pas) / 0.3; m.style.opacity = borne(q * 3); m.style.transform = `translateY(${(1 - ressort(q)) * 40}px)`; }));
  }
  const apres = S.t ? 0.45 : 0.1;
  if (S.liste) {
    const l = el('liste', S.liste.map((x) => `<div>${lier(x)}</div>`).join(''), zone);
    anime.push((t) => [...l.children].forEach((c, i) => { const q = doux((t - apres - i * (S.pas ?? 0.35)) / 0.3); c.style.opacity = q; c.style.transform = `translateX(${(1 - q) * -40}px)`; }));
  }
  if (S.apercu) feuille('apercu', S.apercu, zone, apres);
  if (S.papier) feuille('papier', S.papier, zone, apres);
  if (S.s) { const s = el('s', lier(S.s).replace(/\n/g, '<br>'), zone); anime.push((t) => { const q = doux((t - apres) / 0.4); s.style.opacity = q; s.style.transform = `translateY(${(1 - q) * 24}px)`; }); }
  if (S.pied) el('pied', `<b>Bouteille Ocean</b><span>${S.pied === true ? '' : S.pied}</span>`).style.cssText = `left:${marge.g}px;right:${marge.d}px`;
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode()));
};
window.aller = (t, d) => { for (const f of anime) f(t, d); };
/** Ce qui dépasse du cadre utile, pour refuser une image coupée. */
window.deborde = () => { const z = document.querySelector('.zone'); return z.scrollHeight > z.clientHeight + 40 || z.scrollWidth > z.clientWidth + 2; };

/** Une seule mer court d'une image à l'autre, et la bouteille y avance. i : rang de l'image, n : leur nombre. En vidéo, elle bouge. */
function mer({ i, n, vit = 0 }) {
  const jaune = S.fond !== 'nuit', niveau = vit ? 0.76 : 0.79, toile = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.className = 'fond'; document.body.append(c); return c.getContext('2d'); };
  const y = (x, k, t) => H * (niveau + 0.035 * k) + Math.sin((x + i * W + t * (150 + 60 * k)) / 210 + k * 1.9) * 26 + Math.sin((x + i * W - t * 90) / 97 + k) * 9;
  const nappe = (g, k, couleur, t) => { g.clearRect(0, 0, W, H); g.fillStyle = couleur; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y(x, k, t)); g.lineTo(W, H); g.fill(); };
  const g0 = toile(), b = image('pose', H * (vit ? 0.24 : 0.3)), g1 = toile(), penche = i % 2 ? 42 : 68;
  document.body.classList.add('en-mer');
  anime.push((temps, d) => {
    const t = vit ? temps : 0, x = W * (0.2 + 0.6 * ((i + (vit ? temps / d : 0)) / Math.max(1, vit ? n : n - 1)));
    nappe(g0, 0, jaune ? '#0B6685' : '#0B5570', t); nappe(g1, 1, jaune ? NUIT : '#0F7594', t);
    b.style.left = `${x}px`; b.style.top = `${y(x, 0, t) - H * 0.035}px`; b.style.transform = `translate(-50%,-50%) rotate(${penche + (vit ? Math.sin(t * 2) * 6 : 0)}deg)`;
  });
}
function image(nom, h) { const i = new Image(); i.src = IMAGES[nom]; i.className = 'objet'; i.style.height = `${h}px`; document.body.append(i); return i; }
function bouteille({ i = 'pose', x = 0.62, y = 0.7, h = 0.55, r = 0 }) {
  const e = image(i, h * H);
  anime.push((t) => { e.style.left = `${x * W}px`; e.style.top = `${y * H + Math.sin(t * 1.7) * H * 0.006}px`; e.style.transform = `translate(-50%,-50%) rotate(${r + Math.sin(t * 1.3) * 2}deg)`; });
}
// Le lancer reprend la trajectoire de l'app (core/affiche.ts).
function lancer() {
  const e = image('pose', Math.min(H * 0.5, (W * 0.8) / 0.662));
  anime.push((t) => { const p = throwAt(t * 1000, W, H * 1.08); e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; e.style.transform = `translate(-50%,-50%) rotate(${p.turn}deg) scale(${p.scale})`; e.style.maskImage = `linear-gradient(#000 ${100 - 16 * p.wet}%,transparent ${100 - 9 * p.wet}%)`; });
}
function ouvrir({ y = 0.66, h = 0.5 }) {
  const v = image('vide', h * H), r = image('rouleau', h * H * 0.5), c = image('bouchon', h * H);
  anime.push((t) => {
    const p = borne((t - 0.7) / 0.5), s = doux((t - 1.1) / 0.9), x = W / 2;
    const tremble = t < 0.7 ? Math.sin(t * 60) * 3 * borne(t / 0.7) : 0;
    v.style.cssText += `;left:${x + tremble}px;top:${y * H}px;transform:translate(-50%,-50%)`;
    c.style.cssText += `;left:${x + tremble + p * W * 0.35}px;top:${y * H - h * H * (1.1 * p - 0.9 * p * p)}px;transform:translate(-50%,-50%) rotate(${p * 200}deg);opacity:${1 - borne((p - 0.7) / 0.3)}`;
    r.style.cssText += `;left:${x}px;top:${y * H + h * H * (0.16 - 0.95 * s)}px;transform:translate(-50%,-50%) rotate(${-7 * (1 - s)}deg)`;
  });
}
// Texte après « || » : flouté. C'est la partie qui se lit seulement sur place.
function feuille(cls, { titre, texte, signe, tape }, zone, apres) {
  const [lu, cache = ''] = lier(texte).split('||');
  const p = el(cls, `${titre ? `<h3>${titre}</h3>` : ''}<p><span class="lu"></span><span class="flou">${cache}</span></p>${signe ? `<p class="signe">${signe}</p>` : ''}`, zone), l = p.querySelector('.lu');
  l.innerHTML = [...lu].map((c) => `<i>${c}</i>`).join('');
  const cs = [...l.children], f = p.querySelector('.flou');
  anime.push((t) => {
    const q = doux((t - apres) / 0.4); p.style.opacity = q; p.style.transform = `translateY(${(1 - q) * 60}px)`;
    if (tape) { const n = ((t - apres - 0.3) / tape) * cs.length; cs.forEach((c, i) => { c.style.opacity = i < n ? 1 : 0; }); f.style.opacity = borne((t - apres - 0.3 - tape) / 0.3); }
  });
}
function compte({ de, a, duree = 2, unite = 'm', avant = '' }, zone) {
  const c = el('compte', '', zone);
  anime.push((t) => { c.innerHTML = `${avant}${Math.round(de + (a - de) * doux(t / duree)).toLocaleString('fr-FR')}<small>&nbsp;${unite}</small>`; });
}
/** Carte du monde simplifiée, celle de l'app. de / a : [lon, lat, largeur en degrés]. points : [lon, lat]. */
function carte({ de, a = de, duree = 3, points = [], ligne = false }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.className = 'fond'; document.body.append(c);
  const g = c.getContext('2d'), pin = new Image(); pin.src = IMAGES.repere; pin.style.display = 'none'; document.body.append(pin);
  anime.push((t) => {
    const q = borne(t / duree), e = q * q * (3 - 2 * q), larg = Math.exp(Math.log(de[2]) + (Math.log(a[2]) - Math.log(de[2])) * e), lon = de[0] + (a[0] - de[0]) * e, lat = de[1] + (a[1] - de[1]) * e;
    const k = W / larg, m = (y) => (Math.log(Math.tan(Math.PI / 4 + (y * Math.PI) / 360)) * 180) / Math.PI, X = (o) => W / 2 + (o - lon) * k, Y = (y) => H / 2 - (m(y) - m(lat)) * k;
    g.fillStyle = NUIT; g.fillRect(0, 0, W, H); g.fillStyle = '#0B5570'; g.beginPath();
    for (const r of COTES) { r.forEach(([o, y], i) => { const yy = Y(borne(y, -84, 84)); i ? g.lineTo(X(o), yy) : g.moveTo(X(o), yy); }); g.closePath(); }
    g.fill('evenodd');
    if (ligne && points.length > 1) { g.strokeStyle = JAUNE; g.lineWidth = 9; g.setLineDash([4, 24]); g.lineCap = 'round'; g.beginPath(); points.forEach(([o, y], i) => (i ? g.lineTo(X(o), Y(y)) : g.moveTo(X(o), Y(y)))); g.stroke(); g.setLineDash([]); }
    points.forEach(([o, y], i) => { const s = ressort((t - 0.3 - i * 0.25) / 0.6), h = 170 * s, w = (h * 62) / 78; if (s > 0.01) g.drawImage(pin, X(o) - w / 2, Y(y) - h, w, h); });
  });
}
