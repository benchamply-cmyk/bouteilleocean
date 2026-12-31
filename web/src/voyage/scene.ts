/** Scène 3D de la page Voyage. Deux mondes sur une même toile : le globe (rayon 1) et la côte (en mètres), avec son vrai relief. Chargée à part : le reste du site n'en porte pas le poids. */
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import type { Point } from '../../../core/geo.ts';
import type { Course } from '../../../core/voyage.ts';
import { coastPatch } from './cote.ts';
import { loadLand, type Land } from './relief.ts';

const DEG = Math.PI / 180, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const smooth = (t: number) => t * t * (3 - 2 * t), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const onGlobe = (lat: number, lon: number, r = 1) => { const a = lat * DEG, b = lon * DEG; return V(r * Math.cos(a) * Math.cos(b), r * Math.sin(a), -r * Math.cos(a) * Math.sin(b)); };

export type Options = {
  canvas: HTMLCanvasElement; course: Course; bottles: Point[]; /** Dernière position montrée. */ boat: Point | null;
  /** Couleurs du site : la route, son bord et le fond. */ ink: { line: string; edge: string };
};
type GlobeView = { lat: number; lon: number; d: number; tilt: number; dx: number; dy: number };
export type Scene = {
  state: { view: 'globe' | 'cote'; miles: number; globe: GlobeView };
  /** Appelé après chaque image. */ after: (() => void) | null;
  /** Bateau après tant de milles. */ where(miles: number): Point;
  /** Vole vers une vue du globe. Vrai si un autre mouvement l'a interrompu. */ fly(to: Partial<GlobeView>, ms?: number): Promise<boolean>;
  stop(): void; zoom(k: number): void;
  /** Place à l'écran d'un point du globe, ou null s'il est derrière. */ screen(p: Point): [number, number] | null;
  /** Côtes nettes autour de la route : lourdes, demandées juste avant de s'en approcher. */ sharpen(): Promise<void>;
  dispose(): void;
};

/** Ce qui suit la profondeur logarithmique dans nos propres nuanceurs. */
const DEPTH_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', DEPTH_F = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';

export async function open(o: Options): Promise<Scene> {
  const draw = new T.WebGLRenderer({ canvas: o.canvas, antialias: true, logarithmicDepthBuffer: true });
  draw.toneMapping = T.ACESFilmicToneMapping;
  draw.setPixelRatio(Math.min(devicePixelRatio, 2));
  const image = new T.TextureLoader();
  const load = (name: string, colour = true) => image.loadAsync(`/traversee/${name}.webp`).then((t) => { if (colour) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; });
  const [earth, clouds, waves, boat, land] = await Promise.all([load('terre'), load('nuages', false), load('vagues', false), new GLTFLoader().loadAsync('/traversee/voilier.glb'), o.boat ? loadLand(o.boat) : null]);
  // Une caméra par monde : la profondeur logarithmique ne suit pas un changement de portée.
  const camG = new T.PerspectiveCamera(35, 1, .002, 90), camL = new T.PerspectiveCamera(35, 1, .5, 120000);
  const size = { w: 1, h: 1 };

  // ---------- Le globe ----------
  const G = new T.Scene();
  G.background = new T.Color('#01060a');
  const sunG = new T.DirectionalLight('#fff', 3.4);
  G.add(sunG, sunG.target, new T.AmbientLight('#8fb4d8', .55));
  const ball = new T.Mesh(new T.SphereGeometry(1, 160, 100), new T.MeshStandardMaterial({ map: earth, roughness: .82 }));
  const sky = new T.Mesh(new T.SphereGeometry(1.008, 96, 64), new T.MeshStandardMaterial({ color: '#fff', alphaMap: clouds, transparent: true, depthWrite: false, opacity: .8 }));
  const halo = new T.Mesh(new T.SphereGeometry(1.17, 96, 64), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
    vertexShader: `${DEPTH_V}varying vec3 p;void main(){p=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(p,1.);\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: `${DEPTH_F}varying vec3 p;uniform vec3 c;void main(){\n#include <logdepthbuf_fragment>\nvec3 d=normalize(p);float m=length(c-d*dot(c,d));float a=pow(clamp((1.17-m)/.17,0.,1.),3.2);gl_FragColor=vec4(vec3(.25,.6,1.)*a*.95,a);}`, uniforms: { c: { value: V(0, 0, 0) } } }));
  const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 1800 }, () => V(0, 0, 0).randomDirection().multiplyScalar(40).toArray()).flat(), 3)), new T.PointsMaterial({ color: '#cfe4f0', size: 1.5, sizeAttenuation: false, transparent: true, opacity: .75 }));
  G.add(ball, sky, halo, stars);
  // La route : un trait clair bordé de nuit, qui s'allonge.
  const line: T.Vector3[] = [], along: number[] = [];
  o.course.points.forEach((p, i) => {
    const b = onGlobe(p.lat, p.lon), a = i ? onGlobe(o.course.points[i - 1].lat, o.course.points[i - 1].lon) : b, n = i ? Math.max(1, Math.ceil(a.angleTo(b) / .008)) : 1;
    for (let k = 1; k <= n; k++) { line.push(a.clone().lerp(b, k / n).setLength(1.0016)); along.push(i ? o.course.miles[i - 1] + (k / n) * (o.course.miles[i] - o.course.miles[i - 1]) : 0); }
  });
  const strokes: Line2[] = [];
  if (line.length > 1) {
    const geometry = new LineGeometry();
    geometry.setPositions(line.flatMap((p) => p.toArray()));
    [[o.ink.edge, 8], [o.ink.line, 4]].forEach(([color, linewidth], k) => {
      const l = new Line2(geometry, new LineMaterial({ color: color as string, linewidth: linewidth as number, transparent: true, depthWrite: false, toneMapped: false }));
      l.renderOrder = 3 + k;
      strokes.push(l); G.add(l);
    });
  }
  const spot = (miles: number) => {
    if (line.length < 2) return { i: 1, p: line[0] ?? V(1, 0, 0), d: V(0, 1, 0) };
    let i = 1;
    while (i < along.length - 1 && along[i] < miles) i++;
    const t = clamp((miles - along[i - 1]) / (along[i] - along[i - 1] || 1), 0, 1);
    return { i: i - 1 + t, p: line[i - 1].clone().lerp(line[i], t), d: line[i].clone().sub(line[i - 1]).normalize() };
  };
  // Le bateau, très agrandi vu de loin.
  const ship = boat.scene, small = ship.clone(), carrier = new T.Group();
  carrier.add(small);
  carrier.visible = line.length > 0;
  G.add(carrier);
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(.35, '#ffe07a'); d.addColorStop(1, 'rgba(255,212,71,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const lights = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(o.bottles.flatMap((b) => onGlobe(b.lat, b.lon, 1.002).toArray()), 3)), new T.PointsMaterial({ color: '#fff3b8', size: 15, sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false, map: glow }));
  lights.renderOrder = 5;
  lights.visible = o.bottles.length > 0;
  G.add(lights);
  const place = (miles: number) => {
    const { i, p, d } = spot(miles), y = p.clone().normalize(), x = d.clone().addScaledVector(y, -d.dot(y)).normalize();
    carrier.position.copy(p);
    carrier.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y)));
    for (const l of strokes) l.geometry.instanceCount = Math.max(1, Math.ceil(i));
    return p;
  };

  // ---------- La côte ----------
  const L = new T.Scene(), look = land?.look ?? 232;
  if (land) L.add(...land.meshes);
  const dome = new Sky();
  dome.scale.setScalar(45000);
  L.add(dome);
  const sun = new T.DirectionalLight('#ffcf90', 4.6), ambient = new T.HemisphereLight('#bcd8ee', '#6a5a48', .9);
  L.add(sun, sun.target, ambient);
  sun.castShadow = true;
  draw.shadowMap.enabled = true;
  draw.shadowMap.type = T.PCFShadowMap;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 28, bottom: -10, near: 1, far: 220 });
  sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  waves.wrapS = waves.wrapT = T.RepeatWrapping;
  // Cases fines près du bateau, larges au loin : sur deux triangles géants, la profondeur est trop imprécise et la mer passe par-dessus la coque.
  const sheet = new T.PlaneGeometry(2, 2, 48, 48), flat = sheet.attributes.position;
  for (let i = 0; i < flat.count; i++) flat.setXY(i, 45000 * flat.getX(i) ** 3, 45000 * flat.getY(i) ** 3);
  sheet.computeBoundingSphere();
  const water = new Water(sheet, { textureWidth: 1024, textureHeight: 1024, waterNormals: waves, sunColor: '#ffdca0', waterColor: '#02303c', distortionScale: 2.6, fog: true });
  water.rotation.x = -Math.PI / 2;
  water.material.uniforms.size.value = 1.6;
  L.add(water);
  ship.traverse((m) => { if ((m as T.Mesh).isMesh) m.castShadow = m.receiveShadow = true; });
  const deck = new T.Group(), base = new T.Group();
  deck.add(ship);
  // Le sillage
  const foam = document.createElement('canvas');
  foam.width = 128; foam.height = 512;
  { const g = foam.getContext('2d')!; for (let i = 0; i < 2600; i++) { const y = Math.random() ** 1.6, l = 12 + y * 46, s = Math.random() < .5 ? -1 : 1, x = 64 + (Math.random() < .55 ? s * l * (.8 + Math.random() * .25) : (Math.random() - .5) * l * 1.2); g.fillStyle = `rgba(255,255,255,${(1 - y) ** 1.5 * .32})`; g.beginPath(); g.ellipse(x, y * 500 + 6, 1 + Math.random() * 3, 2 + Math.random() * 6, 0, 0, 7); g.fill(); } }
  const foamy = new T.MeshBasicMaterial({ map: new T.CanvasTexture(foam), transparent: true, depthWrite: false, opacity: .8 });
  // Un sillage par coque.
  const wakes = [-3.08, 3.08].map((side) => new T.Mesh(new T.PlaneGeometry(6, 46).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(-27, .12, side), foamy));
  base.add(...wakes, deck);
  // Le bateau passe de trois quarts devant la terre, éclairé de côté : image choisie, pas l'heure ni le cap réels.
  base.rotation.y = (90 - (look - 114)) * DEG;
  L.add(base);
  const toSun = V(0, 0, 0).setFromSphericalCoords(1, (90 - 11) * DEG, (180 - (look + 46)) * DEG);
  const paint = (s: Sky) => { const u = s.material.uniforms; u.rayleigh.value = 1.5; u.mieCoefficient.value = .0085; u.mieDirectionalG.value = .86; if (u.cloudCoverage) u.cloudCoverage.value = .32; u.sunPosition.value.copy(toSun); };
  paint(dome);
  water.material.uniforms.sunDirection.value.copy(toSun);
  sun.position.copy(toSun).multiplyScalar(90);
  L.fog = new T.FogExp2('#c9b8a6', .000062);
  { const room = new T.Scene(), s = new Sky(), pm = new T.PMREMGenerator(draw); s.scale.setScalar(900); paint(s); room.add(s); L.environment = pm.fromScene(room, 0, 1, 1000).texture; L.environmentIntensity = .35; pm.dispose(); }
  // La coque blanche est à contre-jour : elle reçoit plus de lumière du ciel que la terre, sinon elle paraît grise.
  ship.traverse((m) => { const x = (m as T.Mesh).material as T.MeshStandardMaterial | undefined; if (x) { x.envMap = L.environment; x.envMapIntensity = .85; x.needsUpdate = true; } });

  // ---------- La caméra ----------
  const state: Scene['state'] = { view: 'cote', miles: o.course.total, globe: { lat: 30, lon: -20, d: 3.2, tilt: 0, dx: 0, dy: 0 } };
  const near = { az: look + 180, el: 2.6, r: 58 };
  let before = performance.now(), flight: { t: number; ms: number; f: (k: number) => void; ok: (cut: boolean) => void } | null = null, held = 0, touched = false;
  const resize = () => {
    const r = o.canvas.parentElement!.getBoundingClientRect();
    if (r.width === size.w && r.height === size.h) return;
    size.w = r.width; size.h = r.height;
    draw.setSize(r.width, r.height, false);
    camG.aspect = camL.aspect = r.width / r.height;
    strokes.forEach((l) => l.material.resolution.set(r.width, r.height));
  };
  const frame = (t: number) => {
    const dt = Math.min(60, t - before) / 1000;
    before = t;
    resize();
    if (!size.w || !size.h) return;
    if (flight) { const f = flight, k = clamp((t - f.t) / f.ms, 0, 1); f.f(smooth(k)); if (k >= 1) { flight = null; f.ok(false); } }
    if (state.view === 'globe') {
      const g = state.globe, p = place(state.miles), cam = camG, c = onGlobe(g.lat, g.lon), n = c.clone(), north = V(0, 1, 0).addScaledVector(n, -n.y).normalize(), alt = Math.max(.02, g.d - 1);
      cam.fov = cam.aspect < .8 ? 46 : 35;
      cam.position.copy(c).multiplyScalar(1 + alt * Math.cos(g.tilt)).addScaledVector(north, -alt * Math.sin(g.tilt));
      cam.up.copy(north);
      cam.lookAt(g.d > 2 ? c.clone().multiplyScalar(clamp(3 - g.d, 0, 1)) : c);
      const e = cam.position.distanceTo(p) * .0066 * (cam.fov / 35);
      small.scale.setScalar(e); small.position.y = .4 * e;
      sunG.position.copy(c).add(north.clone().multiplyScalar(.5)).add(V(0, 1, 0).cross(n).multiplyScalar(-.75));
      lights.material.size = alt > 1.2 ? 7 : 15;
      if (!calm) sky.rotation.y += dt * .004;
      sky.material.opacity = .8 * clamp((alt - .25) / .9, 0, 1);
      cam.setViewOffset(size.w, size.h, -g.dx * size.w, -g.dy * size.h, size.w, size.h);
      cam.updateMatrixWorld();
      halo.material.uniforms.c.value.set(0, 0, 0).applyMatrix4(cam.matrixWorldInverse);
      draw.toneMappingExposure = 1;
      draw.render(G, cam);
    } else {
      const s = t / 1000, live = calm ? 0 : 1, cam = camL;
      cam.fov = cam.aspect < .8 ? 46 : 35;
      deck.position.y = Math.sin(s * .9) * .16 * live;
      deck.rotation.set((2.2 + Math.sin(s * .7) * .8 * live) * DEG, 0, Math.sin(s * .9 + 1) * 1.1 * DEG * live);
      water.material.uniforms.time.value = calm ? 3 : s * .55;
      // La caméra se balance lentement, sans jamais tourner le dos à la terre. Dès qu'on la prend en main, elle s'arrête.
      const a = (near.az + (touched || calm ? 0 : Math.sin(s * .06) * 14)) * DEG, e = near.el * DEG, far = near.r * (cam.aspect < .8 ? 1.25 : 1), aim = V(0, 3 + 8 * clamp((near.r - 16) / 42, 0, 1), 0); // De près, on regarde le pont ; de loin, tout le mât.
      cam.position.set(Math.sin(a) * Math.cos(e) * far, Math.max(1.6, aim.y + Math.sin(e) * far), -Math.cos(a) * Math.cos(e) * far);
      const ground = land ? land.height(cam.position.x, cam.position.z) : 0;
      if (cam.position.y < ground + 4) cam.position.y = ground + 4;
      cam.lookAt(aim);
      cam.updateProjectionMatrix();
      dome.position.copy(cam.position);
      draw.toneMappingExposure = .52;
      draw.render(L, cam);
    }
    scene.after?.();
  };

  // ---------- Les gestes ----------
  const fingers = new Map<number, [number, number]>();
  let gap = 0;
  const cv = o.canvas;
  cv.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); held = fingers.size; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    const q = fingers.get(e.pointerId);
    if (!q || flight || !held) return;
    const dx = e.clientX - q[0], dy = e.clientY - q[1];
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) scene.zoom(gap / d); gap = d; return; }
    if (state.view === 'globe') { const g = state.globe, k = ((g.d - .9) * 60) / size.h; g.lon -= (dx * k) / Math.cos(g.lat * DEG); g.lat = clamp(g.lat + dy * k, -80, 80); return; }
    if (!touched) { near.az += calm ? 0 : Math.sin((performance.now() / 1000) * .06) * 14; touched = true; }
    near.az -= dx * .25; near.el = clamp(near.el + dy * .2, 1.5, 85);
  });
  const drop = (e: PointerEvent) => { fingers.delete(e.pointerId); held = fingers.size; gap = 0; };
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); scene.zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });

  let sharp: Promise<void> | null = null;
  const scene: Scene = {
    state, after: null,
    where: (miles) => { const y = spot(miles).p.clone().normalize(); return { lat: Math.asin(y.y) / DEG, lon: Math.atan2(-y.z, y.x) / DEG }; },
    stop() { if (flight) { const f = flight; flight = null; f.ok(true); } },
    fly(to, ms = 1600) {
      scene.stop();
      const from = { ...state.globe }, end = { ...from, ...to };
      end.lon = from.lon + ((((end.lon - from.lon + 180) % 360) + 360) % 360) - 180;
      return new Promise((ok) => { flight = { t: performance.now(), ms: calm ? 1 : ms, ok, f: (k) => { for (const c of Object.keys(end) as (keyof GlobeView)[]) state.globe[c] = from[c] + (end[c] - from[c]) * k; } }; });
    },
    zoom(k) { if (flight) return; if (state.view === 'globe') state.globe.d = clamp(1 + (state.globe.d - 1) * k, 1.12, 5); else near.r = clamp(near.r * k, 14, 900); },
    screen(p) {
      if (state.view !== 'globe') return null;
      const q = onGlobe(p.lat, p.lon, 1.002);
      if (q.clone().normalize().dot(camG.position.clone().sub(q).normalize()) < .08) return null;
      q.project(camG);
      return [((q.x + 1) / 2) * size.w, ((1 - q.y) / 2) * size.h];
    },
    sharpen: () => (sharp ??= coastPatch(o.course.points, earth.image as CanvasImageSource & { width: number; height: number }).then((m) => { if (m) { m.renderOrder = 1; G.add(m); } }).catch(() => { sharp = null; })),
    dispose() {
      draw.setAnimationLoop(null);
      seen.disconnect();
      for (const w of [G, L]) w.traverse((m) => { const x = m as T.Mesh; x.geometry?.dispose(); for (const y of [x.material].flat()) if (y) { for (const t of Object.values(y)) if (t instanceof T.Texture) t.dispose(); y.dispose(); } });
      L.environment?.dispose();
      draw.dispose();
      draw.forceContextLoss();
    },
  };
  let visible = true;
  const seen = new IntersectionObserver((e) => { visible = e[0].isIntersecting; });
  seen.observe(cv);
  draw.setAnimationLoop((t) => {
    // La page a été quittée : la carte graphique est rendue tout de suite.
    if (!cv.isConnected) return scene.dispose();
    if (visible && !document.hidden) frame(t);
  });
  return scene;
}
export type { Land };
