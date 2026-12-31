/** Relief réel autour du bateau, bâti sur l'appareil. Les tuiles viennent de notre serveur, qui les prend dans les données ouvertes « Terrain Tiles » de Mapzen. */
import * as T from 'three';
import { mercX, mercY } from '../atlas.ts';
import type { Point } from '../../../core/geo.ts';

/** `look` : direction à regarder depuis le bateau, vers la plus belle terre. `height` : altitude à cet endroit, en mètres depuis le bateau. */
export type Land = { meshes: T.Mesh[]; look: number; height(x: number, z: number): number };
type Grid = { n: number; /** Mètres par case. */ m: number; /** Place du bateau, en cases. */ bx: number; by: number; h: Float32Array };

const SIDE = 256, WIDE = 3, N = SIDE * WIDE;
/** Eau libre voulue autour du bateau, en mètres. */
const ROOM = 130;

async function grid(p: Point, z: number): Promise<Grid | null> {
  const world = 2 ** z, x = mercX(p.lon) * world, y = mercY(p.lat) * world, x0 = Math.floor(x) - 1, y0 = Math.floor(y) - 1, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  let got = 0;
  await Promise.all(Array.from({ length: WIDE * WIDE }, async (_, i) => {
    const dx = i % WIDE, dy = Math.floor(i / WIDE);
    try {
      const r = await fetch(`/api/voyage/relief/${z}/${(((x0 + dx) % world) + world) % world}/${y0 + dy}`);
      if (!r.ok) return;
      g.drawImage(await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), dx * SIDE, dy * SIDE);
      got++;
    } catch { /* tuile absente : la mer à sa place */ }
  }));
  if (!got) return null;
  const px = g.getImageData(0, 0, N, N).data, h = new Float32Array(N * N);
  for (let i = 0; i < h.length; i++) h[i] = px[i * 4 + 3] ? px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768 : -100;
  return { n: N, m: (40075016.7 * Math.cos((p.lat * Math.PI) / 180)) / (SIDE * world), bx: (x - x0) * SIDE, by: (y - y0) * SIDE, h };
}

const at = (g: Grid, x: number, y: number) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= g.n || j >= g.n ? -100 : g.h[j * g.n + i]; };
const isLand = (h: number) => h > .5;

/** Le bateau quitte le quai pour l'eau libre la plus proche : au port, la carte des hauteurs le mettrait sur la terre. */
function float(g: Grid): boolean {
  const room = Math.ceil(ROOM / g.m), free = (x: number, y: number) => { for (let j = -room; j <= room; j++) for (let i = -room; i <= room; i++) if (i * i + j * j <= room * room && isLand(at(g, x + i, y + j))) return false; return true; };
  for (let r = 0; r * g.m < 4500; r += 2) for (let a = 0; a < Math.max(1, r * 2); a++) {
    const t = (a / Math.max(1, r * 2)) * Math.PI * 2, x = g.bx + r * Math.cos(t), y = g.by + r * Math.sin(t);
    if (free(x, y)) { g.bx = x; g.by = y; return true; }
  }
  return false;
}

/** Direction où la terre monte le plus haut dans le ciel, lissée pour préférer un massif à un rocher. */
function best(g: Grid): number | null {
  const rise = Array.from({ length: 72 }, (_, i) => {
    const a = (i * 5 * Math.PI) / 180;
    let top = 0;
    for (let d = ROOM; d < g.n * g.m; d += g.m) { const h = at(g, g.bx + (Math.sin(a) * d) / g.m, g.by - (Math.cos(a) * d) / g.m); if (h > 0) top = Math.max(top, h / (d + 200)); }
    return top;
  });
  const wide = rise.map((_, i) => [-3, -2, -1, 0, 1, 2, 3].reduce((s, k) => s + rise[(i + k + 72) % 72] * (4 - Math.abs(k)), 0));
  const top = Math.max(...wide);
  return top > 0 ? wide.indexOf(top) * 5 : null;
}

/** Bruit doux, le même à chaque visite. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}

/** Herbe, roche, rivage et neige, choisis selon la pente et l'altitude : aucune photo, et net d'aussi près qu'on veut. */
function ground(snow: number): T.MeshStandardMaterial {
  const m = new T.MeshStandardMaterial({ roughness: .95 });
  m.onBeforeCompile = (s) => {
    s.uniforms.snow = { value: snow };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;varying vec3 vN;uniform float snow;
float ha(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ha(i),ha(i+vec2(1,0)),f.x),mix(ha(i+vec2(0,1)),ha(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*no(p);p=p*2.03+17.;a*=.5;}return s;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{float far=clamp(1.-length(vW.xz)/16000.,0.,1.);float n1=fb(vW.xz/900.),n2=fb(vW.xz/130.),n3=mix(.5,fb(vec2(vW.x+vW.z,vW.y*3.)/14.),far);float sl=1.-normalize(vN).y;
vec3 rock=mix(vec3(.24,.13,.085),vec3(.105,.055,.042),n2);rock=mix(rock,vec3(.42,.22,.10),clamp((n1-.5)*2.4,0.,1.));rock*=.86+.28*sin(vW.y/7.+n2*9.)*.5+.3*(n3-.5);
vec3 grass=mix(vec3(.28,.23,.095),vec3(.09,.125,.042),clamp(n1*1.3-.1+vW.y/1400.,0.,1.));grass=mix(grass,vec3(.04,.068,.025),clamp((n2-.5)*2.6,0.,1.));
vec3 c=mix(grass,rock,clamp((sl-.13)*6.+(n2-.5)*.8,0.,1.));c=mix(c,vec3(.52,.44,.32),clamp((7.-vW.y)/6.,0.,1.)*.6*(1.-clamp(sl*3.,0.,1.)));
c=mix(c,vec3(.86,.9,.95),clamp((vW.y-snow)/250.+(n2-.5)*1.5-sl,0.,1.));c*=.88+.24*n3;diffuseColor.rgb=c;}`);
  };
  return m;
}

function mesh(g: Grid, step: number, matter: T.Material, hole: Grid | null): T.Mesh {
  const n = Math.floor((g.n - 1) / step) + 1, geo = new T.PlaneGeometry(1, 1, n - 1, n - 1), pos = geo.attributes.position as T.BufferAttribute;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = i * step, gy = j * step, x = (gx - g.bx) * g.m, z = (gy - g.by) * g.m;
    let h = at(g, gx, gy);
    if (isLand(h)) {
      const slope = Math.hypot(at(g, gx + 1, gy) - at(g, gx - 1, gy), at(g, gx, gy + 1) - at(g, gx, gy - 1)) / (2 * g.m);
      if (!hole) h += (noise(x / 47, z / 47) + noise(x / 21, z / 21) * .5 - .75) * Math.min(1.2, slope) * 22 * Math.min(1, h / 15);
      h = Math.max(1.5, h);
    } else h = -14;
    // Sous le relief fin, le grossier s'efface.
    if (hole && Math.max(-x / (hole.bx * hole.m), x / ((hole.n - hole.bx) * hole.m), -z / (hole.by * hole.m), z / ((hole.n - hole.by) * hole.m)) < .985) h = -400;
    pos.setXYZ(j * n + i, x, h, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return new T.Mesh(geo, matter);
}

/** Null : pas de relief, faute de réseau. Au large, une mer nue. */
export async function loadLand(p: Point): Promise<Land | null> {
  const [fine, far] = await Promise.all([grid(p, 13), grid(p, 10)]);
  if (!fine) return null;
  if (!float(fine)) return null;
  // Le grossier suit le même décalage que le fin.
  if (far) { const home = 2 ** 13 * SIDE, wide = 2 ** 10 * SIDE, x0 = (Math.floor(mercX(p.lon) * 2 ** 13) - 1) * SIDE, y0 = (Math.floor(mercY(p.lat) * 2 ** 13) - 1) * SIDE; far.bx = ((x0 + fine.bx) / home) * wide - (Math.floor(mercX(p.lon) * 2 ** 10) - 1) * SIDE; far.by = ((y0 + fine.by) / home) * wide - (Math.floor(mercY(p.lat) * 2 ** 10) - 1) * SIDE; }
  const matter = ground(Math.max(200, 4600 - 62 * Math.abs(p.lat)));
  const look = best(fine) ?? (far && best(far));
  // Au large, aucune terre à dessiner.
  if (look === null) return null;
  // Écran tactile : une case sur deux, quatre fois moins de points à dessiner.
  const step = matchMedia('(pointer: coarse)').matches ? 2 : 1;
  return {
    meshes: [mesh(fine, step, matter, null), ...(far ? [mesh(far, 2, matter, fine)] : [])],
    look: look,
    height: (x, z) => Math.max(0, at(fine, fine.bx + x / fine.m, fine.by + z / fine.m)),
  };
}
