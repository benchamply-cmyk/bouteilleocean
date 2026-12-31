/** Globe de l'accueil : notre carte enroulée sur une sphère qui tourne, dessinée sur l'appareil. Aucun service extérieur, aucune bibliothèque. */
import { mercX, mercY } from './atlas.ts';
import { LANG, tr } from '../../core/langue.ts';
import { h } from './dom.ts';

/** Latitudes couvertes par l'image, de haut en bas (images/terre.webp, faite avec `drawGround`, sans noms). */
const TOP = mercY(83), BOTTOM = mercY(-83);
/** Un tour complet, en secondes. */
const TURN = 110;
type Label = [fr: string, en: string, lat: number, lon: number, size: number, land?: boolean];
const LABELS: Label[] = [
  ['Océan|Atlantique', 'Atlantic|Ocean', 27, -43, 62], ['Atlantique|Sud', 'South|Atlantic', -28, -13, 46], ['Océan|Pacifique', 'Pacific|Ocean', 8, -152, 70], ['Pacifique|Sud', 'South|Pacific', -34, -122, 50], ['Pacifique|Nord', 'North|Pacific', 36, 172, 50],
  ['Océan|Indien', 'Indian|Ocean', -20, 78, 62], ['Océan Arctique', 'Arctic Ocean', 78, -5, 60], ['Océan Austral', 'Southern Ocean', -59, 60, 52], ['Océan Austral', 'Southern Ocean', -59, -120, 52],
  ['Europe', 'Europe', 50, 19, 40, true], ['Afrique', 'Africa', 9, 20, 58, true], ['Asie', 'Asia', 47, 92, 64, true], ['Amérique|du Nord', 'North|America', 45, -101, 50, true], ['Amérique|du Sud', 'South|America', -12, -57, 46, true], ['Océanie', 'Oceania', -25, 134, 46, true], ['Antarctique', 'Antarctica', -79, 40, 60, true],
];

const VERT = '#version 300 es\nin vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
// `q` va de -1 à 1 ; la sphère a un rayon de `R`. Autour, un halo.
const FRAG = `#version 300 es
precision highp float;
in vec2 q;out vec4 c;uniform sampler2D t;uniform float lon,lat;uniform vec2 span;
const float R=.94,PI=3.14159265;
void main(){
  float r=length(q);
  float edge=fwidth(r)*1.2;
  vec3 air=vec3(.55,.83,.86);
  float halo=smoothstep(1.,R,r)*.38*step(R,r);
  if(r>R+edge){c=vec4(air*halo,halo);return;}
  vec2 s=q/max(R,r);
  float z=sqrt(max(0.,1.-dot(s,s)));
  float cl=cos(lat),sl=sin(lat);
  vec3 n=vec3(s.x,s.y*cl+z*sl,z*cl-s.y*sl);
  float la=asin(clamp(n.y,-.99999,.99999)),lo=atan(n.x,n.z)+lon;
  float u=lo/(2.*PI)+.5,m=.5-log(tan(PI/4.+la/2.))/(2.*PI),v=(m-span.x)/(span.y-span.x);
  // Au raccord du 180e méridien, la pente de \`u\` saute : on garde la plus douce des deux.
  float a=fract(u),b=fract(u+.5);
  vec2 dx=vec2(abs(dFdx(a))<abs(dFdx(b))?dFdx(a):dFdx(b),dFdx(v)),dy=vec2(abs(dFdy(a))<abs(dFdy(b))?dFdy(a):dFdy(b),dFdy(v));
  vec3 col=textureGrad(t,vec2(a,clamp(v,.002,.998)),dx*.8,dy*.8).rgb;
  col=mix(col,vec3(.72,.85,.86),smoothstep(1.43,1.5,abs(la)));
  float light=clamp(dot(vec3(s,z),normalize(vec3(-.45,.5,.95))),0.,1.);
  col*=.34+.86*light;
  col=mix(col,air,pow(1.-z,3.2)*.55);
  float k=smoothstep(R+edge,R-edge,r);
  c=vec4(col*k,k);
}`;

/** La carte et ses grands noms. Mercator garde les angles : un nom posé à plat reste droit une fois sur la sphère. */
function dressed(img: ImageBitmap): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, W = img.width, k = W / 4096;
  c.width = W; c.height = img.height;
  g.drawImage(img, 0, 0);
  const y = (lat: number) => ((mercY(lat) - TOP) / (BOTTOM - TOP)) * img.height;
  g.strokeStyle = '#F4D06F'; g.globalAlpha = .55; g.lineWidth = 2.4 * k;
  for (const lat of [0, 23.436, -23.436, 66.564, -66.564]) { g.setLineDash(lat ? [18 * k, 9 * k, 3 * k, 9 * k] : []); g.beginPath(); g.moveTo(0, y(lat)); g.lineTo(W, y(lat)); g.stroke(); }
  g.globalAlpha = .16; g.setLineDash([]); g.lineWidth = 1.5 * k;
  for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo((i * W) / 24, 0); g.lineTo((i * W) / 24, img.height); g.stroke(); }
  g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const [fr, en, lat, lon, size, land] of LABELS) {
    // Près des pôles, l'image est agrandie : le nom l'est autant.
    const px = Math.min(3.4, 1 / Math.cos((lat * Math.PI) / 180) ** .8) * size * k * 1.25;
    g.font = land ? `400 ${px * .86}px "IM Fell English SC", Georgia, serif` : `italic 400 ${px}px "IM Fell English", Georgia, serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${px * (land ? .16 : .1)}px`;
    (LANG === 'fr' ? fr : en).split('|').forEach((l, i, all) => {
      const at = y(lat) + (i - (all.length - 1) / 2) * px * 1.08;
      // Un nom posé sur le raccord de l'image s'écrit des deux côtés.
      for (const dx of [-W, 0, W]) { const x = mercX(lon) * W + dx; g.strokeStyle = 'rgba(4,30,46,.6)'; g.lineWidth = px * .14; g.strokeText(l, x, at); g.fillStyle = land ? '#FFF1C9' : '#FBE6A8'; g.fillText(l, x, at); }
    });
  }
  return c;
}

/** Fait tourner le globe dans `place`. `file` : son image, quand elle ne vient pas du site. Sans WebGL ou sans image, l'océan bleu de la page suffit. */
export async function spin(place: HTMLElement, file?: Blob): Promise<void> {
  const canvas = h('canvas', { role: 'img', 'aria-label': tr('Globe qui tourne, avec les océans et les continents.') }), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;
  const small = place.clientWidth * Math.min(2, devicePixelRatio) < 1100 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096;
  const [img] = await Promise.all([
    (file ? Promise.resolve(file) : fetch(small ? '/images/terre-petite.webp' : '/images/terre.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error('globe'))))).then((b) => createImageBitmap(b)),
    document.fonts.load('italic 12px "IM Fell English"'), document.fonts.load('12px "IM Fell English SC"'),
  ]);
  const program = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, dressed(img));
  img.close();
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform2f(gl.getUniformLocation(program, 'span'), TOP, BOTTOM); gl.uniform1f(gl.getUniformLocation(program, 'lat'), .3);
  const lon = gl.getUniformLocation(program, 'lon');

  // Départ sur l'Atlantique. Le globe s'arrête hors de l'écran, onglet caché, ou si la personne préfère moins de mouvement.
  let at = -.72, last = 0, seen = true, turning = !matchMedia('(prefers-reduced-motion: reduce)').matches, queued = 0;
  const frame = (now: number) => {
    queued = 0;
    const side = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
    if (side && canvas.width !== side) { canvas.width = canvas.height = side; gl.viewport(0, 0, side, side); }
    if (turning) at -= (Math.min(100, last ? now - last : 0) / 1000 / TURN) * Math.PI * 2;
    last = now;
    gl.uniform1f(lon, at);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (turning && seen && !document.hidden) next(); else last = 0;
  };
  const next = () => { queued ||= requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) next(); }).observe(canvas);
  document.addEventListener('visibilitychange', next);
  new ResizeObserver(next).observe(canvas);
  const pause = h('button.pause', { type: 'button', onclick: () => { turning = !turning; label(); next(); } });
  const label = () => { pause.textContent = turning ? tr('Arrêter le globe') : tr('Faire tourner le globe'); };
  label();
  place.append(canvas);
  place.after(pause);
  next();
  requestAnimationFrame(() => canvas.classList.add('pret'));
}
