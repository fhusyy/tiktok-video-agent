/* eslint-disable ts-patterns/no-magic-numbers -- постановка кадра: координаты, длительности и сила эффектов — данные стиля */
import type {ReactNode} from 'react';
import {AbsoluteFill, interpolate} from 'remotion';
import {hash} from '../layout';
import {useSceneFrame} from '../time';
import {ink} from './color';
import {Figure} from './Figure';
import {easeOut, entrance, figureAt} from './motion';
import {SETS} from './sets';
import type {Actor, Burst, StoryProps, StoryScene, StoryShot} from './types';
import {BadgeTag, Captions, Meters, SpeechBubble, Title} from './Ui';

const W = 1080;
const H = 1920;
const GROUND = 1322; // линия, на которой стоят персонажи
const BEHIND = 1300; // за прилавком — чуть дальше
const HEAD_TOP = 905;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const INTRO = 26; // кадров на отъезд камеры в начале ролика
const INTRO_ZOOM = 0.28;

type Cam = {x: number; y: number; zoom: number};

// Камера: склейка на смене плана, дальше медленный наезд и едва заметное «дыхание» оператора
const cameraAt = (shots: readonly StoryShot[], end: number, frame: number): Cam => {
  const i = shots.reduce((found, s, k) => (frame >= s.start ? k : found), 0);
  const s = shots[i];
  const until = shots[i + 1]?.start ?? end;
  const t = Math.max(0, Math.min(1, (frame - s.start) / Math.max(1, until - s.start)));
  const settle = 1 + 0.045 * (1 - easeOut((frame - s.start) / 9));
  return {
    x: s.x + Math.sin(frame * 0.021 + i) * 7,
    y: s.y + Math.sin(frame * 0.027 + i * 2) * 5,
    zoom: s.zoom * (1 + s.push * t) * settle,
  };
};

const shakeAt = (bursts: readonly Burst[], frame: number): number =>
  bursts.filter((b) => b.kind === 'shake' && frame >= b.start).reduce((v, b) => v + 20 * Math.exp(-(frame - b.start) / 6), 0);

const SHAPES: Record<'stars' | 'hearts' | 'money' | 'question', {d: string; c: string}> = {
  stars: {d: 'M 0 -30 L 9 -10 L 30 -8 L 14 7 L 19 28 L 0 17 L -19 28 L -14 7 L -30 -8 L -9 -10 Z', c: '#ffd45a'},
  hearts: {d: 'M 0 26 C -44 -6 -20 -34 0 -14 C 20 -34 44 -6 0 26 Z', c: '#ff5f80'},
  money: {d: 'M -34 -18 H 34 V 18 H -34 Z M -8 0 A 8 8 0 1 0 8 0 A 8 8 0 1 0 -8 0', c: '#6cc77f'},
  question: {d: 'M -14 -14 C -14 -38 20 -36 18 -12 C 17 2 2 2 2 14 M 2 28 V 29', c: '#59e6ff'},
};

const BurstFx = ({b, frame, x, y}: {b: Burst; frame: number; x: number; y: number}): ReactNode => {
  if (b.kind === 'shake' || b.kind === 'glitch') return null;
  const t = frame - b.start;
  if (t < 0 || t > 44) return null;
  const {d, c} = SHAPES[b.kind];
  const line = b.kind === 'question';
  return Array.from({length: 11}, (_, i) => {
    const a = -Math.PI / 2 + (hash(i + b.start) - 0.5) * 2.9;
    const v = 13 + hash(i * 3 + b.start) * 13;
    const px = x + Math.cos(a) * v * t;
    const py = y + Math.sin(a) * v * t + 0.34 * t * t;
    const spin = line ? (hash(i * 7) - 0.5) * 40 : (hash(i * 7) - 0.5) * 90 + t * 3 * (i % 2 ? 1 : -1); // «?» должен читаться
    const s = interpolate(t, [0, 5, 32, 44], [0, 1.5, 1.2, 0], clamp) * (0.8 + hash(i) * 0.7);
    return (
      <g key={i} transform={`translate(${px} ${py}) rotate(${spin}) scale(${s})`} fill={line ? 'none' : c} strokeLinejoin="round" strokeLinecap="round">
        {line && <path d={d} stroke={ink(c)} strokeWidth={23} />}
        <path d={d} stroke={line ? c : ink(c)} strokeWidth={line ? 12 : 6} />
      </g>
    );
  });
};

const actorX = (a: Actor, frame: number): number => a.x + entrance(a, frame).dx;
const actorY = (a: Actor): number => (a.behind ? BEHIND : GROUND);

type SceneProps = {scene: StoryScene; index: number; props: StoryProps; frame: number};
const Scene = ({scene, index, props, frame}: SceneProps) => {
  const set = SETS[scene.set];
  const light = set.light[scene.time];
  const uid = `s${index}`;
  const shot = cameraAt(scene.shots, scene.end, frame);
  // первые доли секунды камера отъезжает с крупного: кадр живой с самого начала, а не стоп-кадр
  const cam = index === 0 ? {...shot, zoom: shot.zoom * (1 + INTRO_ZOOM * (1 - easeOut(frame / INTRO)))} : shot;
  const shake = shakeAt(scene.bursts, frame);
  const [sx, sy] = [Math.sin(frame * 2.7) * shake, Math.cos(frame * 3.1) * shake];
  const far = (depth: number): string => `translate(${(cam.x - W / 2) * depth} ${(cam.y - H / 2) * depth * 0.5})`;
  const world = `translate(${W / 2 + sx} ${H / 2 + sy}) scale(${cam.zoom}) translate(${-cam.x} ${-cam.y})`;
  const toScreen = (x: number, y: number) => ({x: W / 2 + (x - cam.x) * cam.zoom, y: H / 2 + (y - cam.y) * cam.zoom});
  const setProps = {time: scene.time, frame, uid, far};
  const blur = cam.zoom > 1.35 ? Math.min(7, (cam.zoom - 1.2) * 9) : 0; // на крупном плане фон уходит из фокуса
  const figures = scene.actors.map((a, i) => {
    const look = props.looks.find((l) => l.id === a.id);
    const {pop} = entrance(a, frame);
    if (!look || pop <= 0) return null;
    return (
      <g key={a.id} transform={`translate(${actorX(a, frame)} ${actorY(a)}) scale(${a.scale * pop})`}>
        <Figure look={look} s={figureAt(a, props.voices, frame, i * 5 + index * 11 + 1)} light={light} frame={frame} uid={`${uid}a${i}`} />
      </g>
    );
  });
  const anchor = (id: string) => {
    const a = scene.actors.find((x) => x.id === id) ?? scene.actors[0];
    const look = props.looks.find((l) => l.id === a?.id);
    const top = look?.extra === 'neural' ? HEAD_TOP + 155 : HEAD_TOP;
    return a ? {x: actorX(a, frame), y: actorY(a) - top * a.scale} : {x: W / 2, y: H / 2};
  };
  return (
    <AbsoluteFill>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{position: 'absolute'}}>
        <g transform={world}>
          <g style={blur > 0 ? {filter: `blur(${blur}px)`} : undefined}>{set.Back(setProps)}</g>
          {figures.filter((_, i) => scene.actors[i].behind)}
          {set.Front?.(setProps)}
          {figures.filter((_, i) => !scene.actors[i].behind)}
          {scene.bursts.map((b, i) => {
            const p = anchor(b.actor);
            return <BurstFx key={i} b={b} frame={frame} x={p.x} y={p.y + 190} />;
          })}
          {/* пылинки в луче света */}
          {Array.from({length: 16}, (_, i) => (
            <circle key={i} cx={((hash(i) * 1300 + frame * (0.3 + hash(i + 4) * 0.5)) % 1300) - 110} cy={300 + hash(i + 9) * 900 + Math.sin(frame * 0.02 + i) * 24} r={2 + hash(i + 2) * 4} fill={light.rim} opacity={0.32 + 0.25 * Math.sin(frame * 0.05 + i * 2)} />
          ))}
        </g>
      </svg>
      <AbsoluteFill style={{background: `linear-gradient(${light.rimSide > 0 ? 235 : 125}deg, ${light.rim}66 0%, transparent 42%)`, mixBlendMode: 'soft-light'}} />
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 42%, transparent 52%, rgba(18,8,44,0.42) 100%), linear-gradient(transparent 64%, rgba(18,8,44,0.5) 86%, rgba(18,8,44,0.72) 100%)'}} />
      {scene.badges.filter((b) => frame >= b.start && frame < b.end).map((b) => <BadgeTag key={b.start} b={b} frame={frame} />)}
      {scene.bubbles.filter((b) => frame >= b.start && frame < b.end).map((b) => {
        const p = anchor(b.actor);
        const at = toScreen(p.x, p.y);
        return <SpeechBubble key={b.start} b={b} frame={frame} x={Math.max(130, Math.min(W - 130, at.x))} y={Math.max(560, Math.min(1180, at.y - 48))} />;
      })}
    </AbsoluteFill>
  );
};

const WIPE = 7; // половина перехода между сценами, кадров
const Wipe = ({at, frame, color}: {at: number; frame: number; color: string}) => {
  const t = (frame - at) / WIPE;
  if (t <= -1 || t >= 1) return null;
  // Две скошенные полосы пролетают через экран; смена сцены спрятана под ними
  const x = t * 2100;
  return (
    <AbsoluteFill>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
        <g transform={`translate(${x} 0)`}>
          <path d="M -700 0 H 1500 L 1780 1920 H -420 Z" transform="translate(-140 0)" fill="#1a1030" />
          <path d="M -560 0 H 1360 L 1640 1920 H -280 Z" transform="translate(-140 0)" fill={color} />
        </g>
      </svg>
    </AbsoluteFill>
  );
};

const Glitch = ({bursts, frame}: {bursts: readonly Burst[]; frame: number}) => {
  const b = bursts.find((x) => x.kind === 'glitch' && frame >= x.start && frame < x.start + 16);
  if (!b) return null;
  return (
    <AbsoluteFill style={{mixBlendMode: 'screen'}}>
      {Array.from({length: 9}, (_, i) => {
        const n = Math.floor(frame / 2) * 13 + i;
        return <div key={i} style={{position: 'absolute', left: hash(n) * 900 - 200, top: hash(n + 1) * H, width: 300 + hash(n + 2) * 700, height: 8 + hash(n + 3) * 54, background: i % 2 ? '#2af0ff' : '#ff2f7d', opacity: 0.55}} />;
      })}
    </AbsoluteFill>
  );
};

export const Story = (props: StoryProps) => {
  const frame = useSceneFrame();
  const index = props.scenes.reduce((found, s, i) => (frame >= s.start ? i : found), 0);
  const scene = props.scenes[index];
  const hero = props.looks[0];
  return (
    <AbsoluteFill style={{backgroundColor: '#1a1030'}}>
      <Scene scene={scene} index={index} props={props} frame={frame} />
      <Glitch bursts={scene.bursts} frame={frame} />
      <Meters meters={props.meters} frame={frame} from={props.titleEnd} />
      <Captions captions={props.captions} frame={frame} accent={props.accent} hero={hero?.eyes ?? '#59e6ff'} />
      {/* переход закрывает весь кадр, шкалы и подписи тоже: иначе они висят на сплошной заливке */}
      {props.scenes.slice(1).map((s) => <Wipe key={s.start} at={s.start} frame={frame} color={props.accent} />)}
      <Title text={props.title} end={props.titleEnd} frame={frame} accent={props.accent} />
    </AbsoluteFill>
  );
};
