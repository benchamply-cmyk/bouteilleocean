import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Image as Dessin, Path, Text as Mot } from 'react-native-svg';
import { bearing, frame, type Point } from '../../core/geo.ts';
import { addStep, COLORS, CREDIT, fit, GUIDE, GUIDE_R, GUIDE_SHOWS, inside, labels, layers, lengthKm, local, nearby, trailPath, type PlanData, type SharedTrail, type Trail, type View as Vue } from '../../core/plan.ts';
import { ZONE_M } from '../../core/recap.ts';
import type { Guide, MyBottle, Opened, Place, PublicBottle } from '../../core/types.ts';
import { tr } from '../../core/langue.ts';
import { api } from './api';
import { around, Plan } from './plan';
import type { Fix } from './position';
import { pathOf, privateCard } from './privees';
import { changed, forget, load, save } from './stock';
import { away, Button, C, Check, day, F, Link, metres, Options, S, Status, useLook, useSay, useStock } from './ui';

const REPERE = require('../assets/images/repere.png') as number;
const planKey = (id: string) => `plan:${id}`, wayKey = (id: string) => `chemin:${id}`, shownKey = (id: string) => `chemin-montre:${id}`;

export const trailOf = (id: string): Trail => load<Trail>(wayKey(id), []);
/** Garde un pas de la marche sur le téléphone. Rien ne part d'ici. */
export function keepStep(id: string, p: Fix): void {
  const old = trailOf(id), next = addStep(old, p);
  if (next !== old) save(wayKey(id), next);
}

/** Carte des environs gardée sur le téléphone, ou null. Une autre position montrée la rend inutile. */
const keptPlan = (id: string, at: Point): PlanData | null => { const p = load<PlanData | null>(planKey(id), null); return p && p.lat === at.lat && p.lon === at.lon ? p : null; };
/** Demande la carte des environs et la garde. Appelée dès que le lien est ouvert, pour partir ensuite sans réseau. */
export async function fetchPlan(id: string, path: string, at: Point): Promise<PlanData> {
  const kept = keptPlan(id, at);
  if (kept) return kept;
  const { plan } = await api<{ plan: PlanData }>('GET', `${path}/plan`);
  save(planKey(id), plan);
  return plan;
}
/** `failed` : elle n'a pas pu venir, sans doute faute de réseau. Une nouvelle demande part toutes les trente secondes. */
function usePlan(id: string, path: string, at: Point): { plan: PlanData | null; failed: boolean } {
  const [plan, setPlan] = useState(() => keptPlan(id, at)), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (plan) return;
    let live = true;
    const ask = () => fetchPlan(id, path, at).then((p) => { if (live) setPlan(p); }).catch(() => { if (live) setFailed(true); });
    void ask();
    const timer = setInterval(() => void ask(), 30_000);
    return () => { live = false; clearInterval(timer); };
  }, [plan, id, path, at.lat, at.lon]);
  return { plan, failed };
}

/** Dessin de la carte des environs : on la déplace du doigt, on zoome avec ses boutons. Rien ici ne demande du réseau. */
function Environs({ plan, name, zone, me = null, trails, height = 340 }: { plan: PlanData; name: string; zone: number; me?: Fix | null; trails: Trail[]; height?: number }) {
  const { sombre } = useLook(), k = COLORS[sombre ? 'nuit' : 'jour'];
  const [wide, setWide] = useState(350), [moved, setMoved] = useState<Vue | null>(null);
  const all = useMemo(() => layers(plan, sombre), [plan, sombre]), user = me && local(plan, me);
  // Tant qu'on n'y touche pas, la carte garde à l'écran la bouteille, la personne et le chemin.
  const auto = useMemo(() => fit(plan, [{ x: 0, y: 0 }, ...(user ? [user] : []), ...trails.flat().map(([lat, lon]) => local(plan, { lat, lon }))]), [plan, me, trails]);
  const view = moved ?? auto, mpp = (2 * view.half) / Math.min(wide, height), w = wide * mpp, t = height * mpp;
  const now = useRef({ view, mpp }), from = useRef(view);
  now.current = { view, mpp };
  const hand = useMemo(() => PanResponder.create({
    // Un vrai déplacement seulement : un simple appui reste à la page.
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6, onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { from.current = now.current.view; },
    onPanResponderMove: (_, g) => setMoved(inside(plan, { ...from.current, half: now.current.view.half, x: from.current.x - g.dx * now.current.mpp, y: from.current.y - g.dy * now.current.mpp })),
  }), [plan]);
  const zoom = (f: number) => setMoved(inside(plan, { ...view, half: view.half * f }));
  // Le fond ne change pas pendant la marche : il ne se redessine qu'avec le zoom, qui fixe l'épaisseur des traits.
  const ground = useMemo(() => all.map((s, i) => <Path key={i} d={s.d} fill={s.fill ?? 'none'} stroke={s.stroke} strokeWidth={s.w ? s.w * mpp : 0} strokeDasharray={s.dash?.map((n) => n * mpp)} strokeLinecap={s.dash ? 'butt' : 'round'} strokeLinejoin="round" />), [all, mpp]);
  const press = (text: string, label: string, act: () => void) => (
    <Pressable key={text} accessibilityRole="button" accessibilityLabel={label} onPress={act} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.papier, opacity: pressed ? 0.7 : 1 })}>
      <Text allowFontScaling={false} style={{ fontFamily: F.gras, fontSize: 24, color: C.nuit }}>{text}</Text>
    </Pressable>);
  return (
    <View onLayout={(e: LayoutChangeEvent) => setWide(e.nativeEvent.layout.width)} style={{ height, overflow: 'hidden', borderRadius: 14, backgroundColor: k.terre }}>
      <View accessible accessibilityRole="image" accessibilityLabel={tr`Carte des environs de ${name}`} style={{ flex: 1 }} {...hand.panHandlers}>
        <Svg width={wide} height={height} viewBox={`${view.x - w / 2} ${view.y - t / 2} ${w} ${t}`}>
          <G>{ground}</G>
          {zone ? <Circle cx={0} cy={0} r={zone} fill="rgba(236,197,92,0.35)" stroke={C.nuit} strokeWidth={1.5 * mpp} /> : null}
          {trails.filter((q) => q.length > 1).flatMap((q, i) => { const d = trailPath(plan, q); return ([[C.nuit, 8], [C.jaune, 4]] as const).map(([color, n]) => <Path key={`${i} ${n}`} d={d} fill="none" stroke={color} strokeWidth={n * mpp} strokeLinecap="round" strokeLinejoin="round" />); })}
          {labels(plan, { ...view, half: w / 2 }, mpp, t / 2).flatMap((n) => [true, false].map((halo) => <Mot key={`${n.t} ${halo}`} x={n.x} y={n.y} textAnchor="middle" fontFamily={n.k === 4 ? F.texte : F.gras} fontSize={n.size * mpp} fill={halo ? k.halo : k.nom} stroke={halo ? k.halo : 'none'} strokeWidth={halo ? 4 * mpp : 0}>{n.t}</Mot>))}
          <Dessin href={REPERE} x={-17 * mpp} y={-46 * mpp} width={34 * mpp} height={46 * mpp} />
          {user ? <G transform={`translate(${user.x} ${user.y}) scale(${mpp})`}><Circle r={15} fill={C.nuit} stroke={C.blanc} strokeWidth={3} /><Path d="M0 -9L6 7L0 3.5L-6 7Z" fill={C.jaune} transform={`rotate(${bearing(me!, plan)})`} /></G> : null}
        </Svg>
      </View>
      <View style={{ position: 'absolute', top: 8, right: 8, gap: 6 }}>{press('+', tr('Zoomer'), () => zoom(0.6))}{press('−', tr('Dézoomer'), () => zoom(1.7))}{press('◎', tr('Tout revoir'), () => setMoved(null))}</View>
      <Text allowFontScaling={false} style={{ position: 'absolute', left: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, fontFamily: F.texte, fontSize: 11, color: C.blanc, backgroundColor: C.nuit }}>{CREDIT}</Text>
    </View>
  );
}

/** « Guidez-moi » sur la fiche d'une bouteille privée : la carte, la position et le chemin. La flèche et les mètres sont au bas de l'écran. */
export function GuidezMoi({ b, me, on }: { b: PublicBottle; me: Fix | null; on: boolean }) {
  const { T } = useLook();
  const { plan, failed } = usePlan(b.id, pathOf(b.id), b), trail = useMemo(() => [trailOf(b.id)], [b.id, me]);
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Guidez-moi')}</Text>
      {plan ? <Environs plan={plan} name={b.title || tr`Bouteille n° ${b.num}`} zone={ZONE_M[b.place]} me={me} trails={trail} />
        : <Text style={T.p}>{failed ? tr('La carte des environs viendra avec du réseau. La flèche et la distance marchent déjà.') : tr('La carte des environs se charge…')}</Text>}
      {plan ? <Text style={T.doux}>{tr('Cette carte est gardée sur ton appareil : elle marche sans réseau.')}</Text> : null}
      {on ? <Text style={T.doux}>{tr('Ton chemin s\'enregistre sur cet appareil, tant que cette page est ouverte.')}</Text> : null}
    </View>
  );
}

/** Après l'ouverture : la personne revoit son chemin, et choisit de le montrer ou non. */
export function MonChemin({ o }: { o: Opened }) {
  const { T } = useLook();
  useStock();
  const card = privateCard(o.id), [trail] = useState(() => trailOf(o.id)), [gone, setGone] = useState(false), [say, , run] = useSay();
  if (!card || trail.length < 2 || gone || !o.receipt) return null;
  return <Chemin o={o} card={card} trail={trail} say={say} run={run} drop={() => { forget(wayKey(o.id)); setGone(true); }} title={T.h2} />;
}
function Chemin({ o, card, trail, say, run, drop, title }: { o: Opened; card: PublicBottle; trail: Trail; say: ReturnType<typeof useSay>[0]; run: ReturnType<typeof useSay>[2]; drop: () => void; title: object }) {
  const { T } = useLook();
  const { plan } = usePlan(o.id, pathOf(o.id), card), who = o.from || tr('l\'auteur'), shown = load(shownKey(o.id), false), list = useMemo(() => [trail], [trail]);
  const near = plan ? nearby(trail, card, plan.r - ZONE_M[card.place]) : [];
  const send = (points: Trail) => run(async () => { await api('POST', `${pathOf(o.id)}/trail`, { receipt: o.receipt, points }); save(shownKey(o.id), points.length > 0); changed(); });
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={title}>{tr('Ton chemin')}</Text>
      <Text style={T.doux}>{tr`${away(lengthKm(trail))} de marche, gardés sur cet appareil. ${who} ne voit rien sans ton accord, et seulement ce que tu as marché sur cette carte.`}</Text>
      {plan ? <Environs plan={plan} name={o.title || tr`Bouteille n° ${o.num}`} zone={0} trails={list} /> : null}
      {shown ? <Button kind="contour" label={tr('Ne plus le montrer')} onPress={() => send([])} /> : near.length > 1 ? <Button label={tr`Montrer mon chemin à ${who}`} onPress={() => send(near)} /> : null}
      <Status say={say} />
      <Link label={tr('Effacer ce chemin de mon appareil')} onPress={drop} />
    </View>
  );
}

/** Point montré, arrondi comme sur le serveur. */
const shownAt = (b: MyBottle): Point => { const n = b.place === 'exacte' ? 4 : b.place === 'quartier' ? 2 : 1; return { lat: Number(b.lat!.toFixed(n)), lon: Number(b.lon!.toFixed(n)) }; };

/** Page de l'auteur : accusé de réception, carte que l'autre personne aura, chemin qu'elle a choisi de montrer, et vue 3D. */
export function GuideAuteur({ b }: { b: MyBottle }) {
  const { T } = useLook();
  const at = useMemo(() => shownAt(b), [b]), { plan, failed } = usePlan(b.id, `/b/${b.secret}`, at), [shared, setShared] = useState<SharedTrail[]>([]), [flat, setFlat] = useState(true);
  useEffect(() => { let live = true; api<{ trails: SharedTrail[] }>('GET', `/bottles/${b.id}/trails`).then((r) => { if (live) setShared(r.trails); }).catch(() => {}); return () => { live = false; }; }, [b]);
  const trails = useMemo(() => shared.map((t) => t.points), [shared]), lines = useMemo(() => trails.map((points) => ({ estimated: false, points })), [trails]);
  const p = { lat: b.lat!, lon: b.lon! }, seen = frame([p, ...trails.flat().map(([lat, lon]) => ({ lat, lon }))]), name = b.title || tr`Bouteille n° ${b.num}`;
  return (
    <View style={S.bloc}>
      <Text accessibilityRole="header" style={T.h2}>{tr('Guidez-moi')}</Text>
      <Text style={T.p}>{[b.received_at ? tr`Lien ouvert le ${day(b.received_at)}.` : tr('Le lien n\'a pas encore été ouvert.'), b.found && b.opened_at ? tr`Bouteille ouverte sur place le ${day(b.opened_at)}.` : ''].filter(Boolean).join(' ')}</Text>
      <Text style={T.doux}>{shared.length ? tr`Son chemin, montré avec son accord le ${day(shared[0].found_at)}.` : tr('Son chemin s\'affichera ici si la personne choisit de te le montrer après l\'ouverture.')}</Text>
      {flat ? plan ? <Environs plan={plan} name={name} zone={ZONE_M[b.place as Place]} trails={trails} /> : <Text style={T.doux}>{failed ? tr('La carte des environs n\'est pas encore prête. Elle se fera à la prochaine visite.') : tr('La carte des environs se charge…')}</Text>
        : <View style={{ height: 380, overflow: 'hidden' }}><Plan start="globe" pins={[{ id: b.id, ...p, label: name, place: 'exacte' }]} trace={lines} initialRegion={around(seen.p, Math.max(0.6, seen.km))} /></View>}
      <Button kind="contour" label={flat ? tr('Voir en 3D') : tr('Voir à plat')} onPress={() => setFlat(!flat)} />
    </View>
  );
}

/** Choix de l'auteur : taille de la carte et ce qu'elle montre. */
export function ChoixGuide({ guide = GUIDE, onChange }: { guide?: Guide; onChange: (g: Guide) => void }) {
  const { T } = useLook();
  return (
    <View style={S.bloc}>
      <Text style={T.label}>{tr('Carte des environs, gardée sans réseau')}</Text>
      <Text style={T.doux}>{tr('La personne la reçoit avec le lien. Une flèche la guide dessus, même hors connexion.')}</Text>
      <Options value={String(guide.r)} onPick={(r) => onChange({ ...guide, r: Number(r) })} list={GUIDE_R.map((m) => [String(m), tr`${metres(m)} autour`])} />
      {GUIDE_SHOWS.map(([k, label]) => <Check key={k} label={label} on={guide.show.includes(k)} onPress={() => onChange({ ...guide, show: GUIDE_SHOWS.map(([s]) => s).filter((s) => (s === k) !== guide.show.includes(s)) })} />)}
    </View>
  );
}
