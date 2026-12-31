/** Côtes nettes posées sur le globe, autour de la route : l'image de la Terre est floue d'aussi près. */
import * as T from 'three';
import { parseFine } from '../../../core/atlas.ts';
import { clipRing, type Point } from '../../../core/geo.ts';

const DEG = Math.PI / 180, MARGIN = 7, SIDE = 2048;

export async function coastPatch(route: Point[], earth: CanvasImageSource & { width: number; height: number }): Promise<T.Mesh | null> {
  if (!route.length) return null;
  const lats = route.map((p) => p.lat), lons = route.map((p) => p.lon);
  const box = { minLat: Math.min(...lats) - MARGIN, maxLat: Math.max(...lats) + MARGIN, minLon: Math.min(...lons) - MARGIN * 1.5, maxLon: Math.max(...lons) + MARGIN * 1.5 };
  const dLon = box.maxLon - box.minLon, dLat = box.maxLat - box.minLat;
  // Un océan entier, un pôle ou le 180e méridien : l'image de la Terre suffit.
  if (Math.max(dLon, dLat) > 70 || box.minLon < -180 || box.maxLon > 180 || box.minLat < -80 || box.maxLat > 80) return null;
  const rings = parseFine(await fetch('/monde/cotes-pres.txt').then((r) => { if (!r.ok) throw new Error('cotes'); return r.text(); }));
  const k = SIDE / Math.max(dLon, dLat), w = Math.round(dLon * k), h = Math.round(dLat * k), c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = w; c.height = h;
  g.imageSmoothingQuality = 'high';
  g.drawImage(earth, ((box.minLon + 180) / 360) * earth.width, ((90 - box.maxLat) / 180) * earth.height, (dLon / 360) * earth.width, (dLat / 180) * earth.height, 0, 0, w, h);
  const shore = new Path2D(), sea = new Path2D();
  sea.rect(0, 0, w, h);
  for (const r of rings) {
    if (r.maxLon < box.minLon || r.minLon > box.maxLon || r.maxLat < box.minLat || r.minLat > box.maxLat) continue;
    const pts = clipRing(r, box, .3 / k);
    if (pts.length < 3) continue;
    const one = new Path2D();
    pts.forEach(([lon, lat], i) => one[i ? 'lineTo' : 'moveTo']((lon - box.minLon) * k, (box.maxLat - lat) * k));
    one.closePath();
    shore.addPath(one); sea.addPath(one);
  }
  g.save();
  g.clip(sea, 'evenodd');
  g.fillStyle = 'rgba(9,24,56,.86)'; g.fillRect(0, 0, w, h);
  g.lineJoin = 'round';
  for (const [width, colour] of [[26, 'rgba(34,96,140,.16)'], [14, 'rgba(48,128,164,.2)'], [6, 'rgba(96,178,196,.28)']] as const) { g.lineWidth = width; g.strokeStyle = colour; g.stroke(shore); }
  g.restore();
  // Bords fondus : le morceau se perd dans l'image de la Terre.
  g.globalCompositeOperation = 'destination-in';
  const fade = MARGIN * k * .8;
  for (const [x0, y0, x1, y1] of [[0, 0, w, 0], [0, 0, 0, h]]) {
    const d = g.createLinearGradient(x0, y0, x1, y1), t = fade / Math.max(x1, y1);
    d.addColorStop(0, 'rgba(0,0,0,0)'); d.addColorStop(t, '#000'); d.addColorStop(1 - t, '#000'); d.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = d; g.fillRect(0, 0, w, h);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  const at = new T.SphereGeometry(1.0006, 128, 128, (box.minLon + 180) * DEG, dLon * DEG, (90 - box.maxLat) * DEG, dLat * DEG);
  return new T.Mesh(at, new T.MeshStandardMaterial({ map, roughness: .82, transparent: true, depthWrite: false }));
}
