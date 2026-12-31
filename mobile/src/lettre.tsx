import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState, type ComponentProps } from 'react';
import { Image, Text, View } from 'react-native';
import type { FileView, Kind, Leg, Look, Phrase } from '../../core/types.ts';
import { fileUrl } from './api';
import { Signaler } from './accord';
import { Bandeau, Titre } from './affiche';
import { TexteAnime } from './papier';
import { OPENING } from '../../core/ouverture.ts';
import { Nom, Button, C, day, Paper, S, T_NUIT, useLook } from './ui';
import { tr } from '../../core/langue.ts';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Voice({ uri }: { uri: string }) {
  const { P, T } = useLook();
  const player = useAudioPlayer(uri), s = useAudioPlayerStatus(player);
  const play = async () => {
    if (s.playing) return player.pause();
    if (s.didJustFinish || (s.duration > 0 && s.currentTime >= s.duration - 0.1)) await player.seekTo(0);
    player.play();
  };
  return (
    <View style={[S.ligne, { backgroundColor: P.carte, padding: 12, borderWidth: 2, borderColor: P.trait }]}>
      <Button kind="contour" label={s.playing ? tr('Pause') : tr('Écouter')} onPress={play} />
      <Text style={[T.doux, { fontVariant: ['tabular-nums'] }]}>{clock(s.currentTime)}{s.duration ? ` / ${clock(s.duration)}` : ''}</Text>
    </View>
  );
}
function Video({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', aspectRatio: 4 / 3, backgroundColor: C.nuit }} />;
}
/** Une photo garde ses proportions, connues seulement une fois chargée. */
function Photo({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState(4 / 3);
  return <Image source={{ uri }} accessibilityLabel={tr("Photo jointe")} resizeMode="contain" onLoad={(e) => { const { width, height } = e.nativeEvent.source; if (width && height) setRatio(width / height); }}
    style={{ width: '100%', aspectRatio: Math.max(ratio, 0.7), backgroundColor: 'rgba(0,0,0,0.05)' }} />;
}
export function FileItem({ kind, uri }: { kind: Kind; uri: string }) {
  return kind === 'photo' ? <Photo uri={uri} /> : kind === 'voix' ? <Voice uri={uri} /> : <Video uri={uri} />;
}
export function Files({ files }: { files?: FileView[] }) {
  return files?.length ? <View style={S.bloc}>{files.map((f) => <FileItem key={f.id} kind={f.kind} uri={fileUrl(f.url)} />)}</View> : null;
}

/** Phrase et message, dans les couleurs et l'écriture du papier qui les porte. */
export function Feuille({ o }: { o: Look & { body?: string; phrase?: Phrase | null } }) {
  const { T } = useLook();
  return <>{o.phrase ? <Text selectable style={T.phrase}>{o.phrase.text}</Text> : null}{o.body ? <TexteAnime text={o.body} motion={o.motion} wait={OPENING.film - OPENING.full} /> : null}</>;
}
function Cachet({ from, text }: { from: string; text: string }) {
  const { T } = useLook();
  return <View><Text style={from ? T.signature : T.label}>{from || tr('Sans signature')}</Text><Text style={T.doux}>{text}</Text></View>;
}

/** Bouteille ouverte : son titre en grand sur la photo, sa feuille, le signalement. `found` est la date de découverte, si elle compte : commune à la chasse et au lien privé. */
export function Letter({ heading, found, o, report }: { heading: string; found?: string; o: Look & { title?: string; body?: string; phrase?: Phrase | null; from: string; num: number; thrown_at: string; files?: FileView[] }; report: ComponentProps<typeof Signaler>['send'] }) {
  return (
    <View style={S.bloc}>
      <Bandeau photo="plage" height={340} above>
        {o.title ? <Text style={T_NUIT.label}>{heading}</Text> : null}
        <Titre ecrit={!!o.title} text={o.title || heading} max={50} color={C.jaune} />
      </Bandeau>
      <Paper paper={(o.paper ?? 'feuille') === 'feuille' ? 'sable' : o.paper} style={{ marginTop: -100, marginBottom: 18 }}>
        <Feuille o={o} />
        <Files files={o.files} />
        <Cachet from={o.from} text={tr`Bouteille n° ${o.num}, jetée le ${day(o.thrown_at)}${found ? tr`, trouvée le ${day(found)}` : ''}`} />
      </Paper>
      <Signaler label={tr("Signaler ce message")} what="message" send={report} />
    </View>
  );
}

/** Messages d'avant, dans une bouteille qui a voyagé. */
export function Voyages({ legs }: { legs?: Leg[] }) {
  const { T } = useLook();
  return legs?.length ? <View style={S.bloc}>
    <Text accessibilityRole="header" style={T.h2}>{tr('Elle a voyagé')}</Text>
    <Text style={T.doux}>{tr('Ce qu\'elle disait avant d\'arriver ici, du premier message au dernier.')}</Text>
    {legs.map((l) => <Paper key={`${l.num} ${l.thrown_at}`}>
      {l.title ? <Nom said={l.title} or="" /> : null}
      {l.body ? <Text selectable style={T.lettre}>{l.body}</Text> : null}
      <Files files={l.files} />
      <View><Text style={T.signature}>{l.from || tr('Sans signature')}</Text><Text style={T.doux}>{tr`Bouteille n° ${l.num}, jetée le ${day(l.thrown_at)}`}</Text></View>
    </Paper>)}
  </View> : null;
}
