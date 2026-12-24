import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import type { FileView, Kind } from '../../core/types.ts';
import { fileUrl } from './api';
import { Bandeau, Titre } from './affiche';
import { Button, C, day, Field, Link, Paper, S, Status, T, T_NUIT, useSay, useT } from './ui';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Voice({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri), s = useAudioPlayerStatus(player);
  const play = async () => {
    if (s.playing) return player.pause();
    if (s.didJustFinish || (s.duration > 0 && s.currentTime >= s.duration - 0.1)) await player.seekTo(0);
    player.play();
  };
  return (
    <View style={[S.ligne, { backgroundColor: C.blanc, padding: 12, borderWidth: 2, borderColor: C.trait }]}>
      <Button kind="contour" label={s.playing ? 'Pause' : 'Écouter'} onPress={play} />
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
  return <Image source={{ uri }} accessibilityLabel="Photo jointe" resizeMode="contain" onLoad={(e) => { const { width, height } = e.nativeEvent.source; if (width && height) setRatio(width / height); }}
    style={{ width: '100%', aspectRatio: Math.max(ratio, 0.7), backgroundColor: 'rgba(0,0,0,0.05)' }} />;
}
export function FileItem({ kind, uri }: { kind: Kind; uri: string }) {
  return kind === 'photo' ? <Photo uri={uri} /> : kind === 'voix' ? <Voice uri={uri} /> : <Video uri={uri} />;
}
export function Files({ files }: { files?: FileView[] }) {
  return files?.length ? <View style={S.bloc}>{files.map((f) => <FileItem key={f.id} kind={f.kind} uri={fileUrl(f.url)} />)}</View> : null;
}

/** Bouteille ouverte : son titre en grand sur la photo, sa feuille, le signalement. `found` est la date de découverte, si elle compte : commune à la chasse et au lien privé. */
export function Letter({ heading, found, o, report }: { heading: string; found?: string; o: { title?: string; body?: string; from: string; num: number; thrown_at: string; files?: FileView[] }; report: (reason: string) => Promise<unknown> }) {
  const [step, setStep] = useState<'non' | 'ecrit' | 'fait'>('non'), [why, setWhy] = useState(''), [say, , run] = useSay(), sur = useT();
  return (
    <View style={S.bloc}>
      <Bandeau photo="plage" height={340}>
        {o.title ? <Text style={T_NUIT.label}>{heading}</Text> : null}
        <Titre text={o.title || heading} max={76} color={C.jaune} />
      </Bandeau>
      <Paper style={{ marginTop: -100, marginBottom: 18 }}>
        {o.body ? <Text selectable style={T.lettre}>{o.body}</Text> : null}
        <Files files={o.files} />
        <View><Text style={T.signature}>{o.from || 'Sans signature'}</Text><Text style={T.doux}>Bouteille n° {o.num}, jetée le {day(o.thrown_at)}{found ? `, trouvée le ${day(found)}` : ''}</Text></View>
      </Paper>
      {step === 'non' ? <Link label="Signaler ce message" onPress={() => setStep('ecrit')} />
        : step === 'fait' ? <Text style={sur.p}>Merci. La bouteille est retirée en attendant une vérification.</Text>
        : <View style={S.bloc}>
            <Field label="Qu'est-ce qui ne va pas ?" multiline maxLength={500} value={why} onChangeText={setWhy} />
            <Status say={say} />
            <Button label="Envoyer le signalement" onPress={() => run(async () => { await report(why); setStep('fait'); })} />
          </View>}
    </View>
  );
}
