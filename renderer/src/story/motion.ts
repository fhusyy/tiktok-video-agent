/* eslint-disable ts-patterns/no-magic-numbers -- постановка движения: координаты рук, углы, длительности в кадрах — данные анимации */
import {blink, clamp01, hash} from '../layout';
import type {Actor, ActorKey, Item, Mood, Pose, Voice, Wear} from './types';

// ---------- Лицо ----------
export type Face = {
  lid: number; // верхнее веко: 1 — открыто, 0 — по центру глаза, отрицательное — ниже центра
  slant: number; // наклон века: минус — злой, плюс — грустный
  low: number; // нижнее веко: 1 — опущено, минус — поднято дугой (улыбка глазами)
  browY: number;
  browTilt: number;
  browArc: number;
  smile: number;
  open: number;
  width: number;
  skew: number; // кривая ухмылка
  iris: number;
  blush: number;
  roll: number;
  tears: number;
  sweat: number;
};

const BASE: Face = {
  lid: 0.86, slant: 0, low: 0.82, browY: 0, browTilt: 0, browArc: 1, smile: 0.25, open: 0, width: 1, skew: 0, iris: 1, blush: 0.35, roll: 0, tears: 0, sweat: 0,
};

const FACES: Record<Mood, Partial<Face>> = {
  neutral: {},
  happy: {lid: 0.9, low: 0.5, browY: -8, smile: 0.95, width: 1.12, blush: 0.8, roll: 3},
  laugh: {lid: 0.42, low: -0.34, browY: -14, smile: 1.1, open: 0.75, width: 1.2, blush: 1, roll: -4},
  smug: {lid: 0.36, low: 0.52, browY: -3, browTilt: 4, browArc: 1.2, smile: 0.55, skew: 0.8, width: 0.95, roll: 5},
  angry: {lid: 0.6, slant: -0.5, low: 0.55, browY: 14, browTilt: 22, browArc: 0.3, smile: -0.7, open: 0.14, width: 0.95, iris: 0.82, blush: 0.6, roll: -2},
  sad: {lid: 0.62, slant: 0.4, low: 0.75, browY: -6, browTilt: -20, browArc: 0.7, smile: -0.75, width: 0.78, iris: 1.08, roll: 6},
  cry: {lid: 0.5, slant: 0.5, low: 0.25, browY: -8, browTilt: -26, browArc: 0.5, smile: -1, open: 0.4, width: 0.9, iris: 1.12, blush: 1, roll: 4, tears: 1},
  surprised: {lid: 1.12, low: 1.08, browY: -30, browArc: 1.7, smile: -0.05, open: 0.62, width: 0.62, iris: 0.78, roll: -3},
  scared: {lid: 1.14, slant: 0.2, low: 1.02, browY: -22, browTilt: -22, browArc: 0.9, smile: -0.8, open: 0.34, width: 1.12, iris: 0.6, blush: 0, sweat: 1},
  suspicious: {lid: 0.34, slant: -0.12, low: 0.4, browY: 6, browTilt: 9, browArc: 0.6, smile: -0.2, skew: -0.5, width: 0.7, roll: -5},
  bored: {lid: 0.2, low: 0.75, browY: 3, browArc: 0.4, smile: -0.18, width: 0.82, blush: 0.1},
  love: {lid: 0.8, low: 0.35, browY: -16, browTilt: -6, browArc: 1.3, smile: 0.9, width: 0.95, iris: 1.22, blush: 1.3, roll: 8},
  frozen: {lid: 0.72, low: 0.78, browY: -4, smile: 0.35, open: 0.3, width: 0.9, iris: 1, roll: 7, blush: 0},
};
const FACE_KEYS = Object.keys(BASE) as (keyof Face)[];
export const faceOf = (mood: Mood): Face => ({...BASE, ...FACES[mood]});

// ---------- Руки ----------
// lead — рука со стороны взгляда, off — вторая. Координаты от точки между ступнями, вправо — в сторону взгляда
export type HandShape = 'relaxed' | 'open' | 'point' | 'fist' | 'hold';
type Arm = {x: number; y: number; hand: HandShape};
const POSES: Record<Pose, {lead: Arm; off: Arm}> = {
  idle: {lead: {x: 154, y: -226, hand: 'relaxed'}, off: {x: -154, y: -226, hand: 'relaxed'}},
  hips: {lead: {x: 112, y: -300, hand: 'fist'}, off: {x: -112, y: -300, hand: 'fist'}},
  explain: {lead: {x: 238, y: -436, hand: 'open'}, off: {x: -206, y: -380, hand: 'open'}},
  point: {lead: {x: 292, y: -486, hand: 'point'}, off: {x: -112, y: -300, hand: 'fist'}},
  think: {lead: {x: 62, y: -512, hand: 'point'}, off: {x: 66, y: -356, hand: 'fist'}},
  facepalm: {lead: {x: 34, y: -668, hand: 'open'}, off: {x: -150, y: -262, hand: 'relaxed'}},
  shrug: {lead: {x: 246, y: -500, hand: 'open'}, off: {x: -246, y: -500, hand: 'open'}},
  cheer: {lead: {x: 206, y: -770, hand: 'fist'}, off: {x: -206, y: -770, hand: 'fist'}},
  offer: {lead: {x: 226, y: -420, hand: 'hold'}, off: {x: -154, y: -226, hand: 'relaxed'}},
  phone: {lead: {x: 184, y: -634, hand: 'hold'}, off: {x: -112, y: -300, hand: 'fist'}},
  wave: {lead: {x: 224, y: -700, hand: 'open'}, off: {x: -154, y: -226, hand: 'relaxed'}},
  cross: {lead: {x: -74, y: -404, hand: 'fist'}, off: {x: 74, y: -380, hand: 'fist'}},
  cry: {lead: {x: 78, y: -610, hand: 'fist'}, off: {x: -78, y: -610, hand: 'fist'}},
};

// ---------- Сглаживание по ключам ----------
export const easeOut = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const inOut = (t: number): number => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};
// С перелётом: руки и голова чуть проскакивают цель и возвращаются
const backOut = (t: number): number => {
  const k = clamp01(t) - 1;
  return 1 + 2.4 * k * k * k + 1.4 * k * k;
};

const follow = (keys: readonly ActorKey[], frame: number, pick: (k: ActorKey) => number, lag: number, frames: number, ease: (t: number) => number): number =>
  keys.slice(1).reduce((v, k) => (frame > k.t + lag ? v + (pick(k) - v) * ease((frame - k.t - lag) / frames) : v), pick(keys[0]));

const facing = (k: ActorKey): number => (k.look < 0 ? -1 : 1);

const armSide = (k: ActorKey, side: -1 | 1): Arm => {
  const dir = facing(k);
  const arm = dir === side ? POSES[k.pose].lead : POSES[k.pose].off;
  return {...arm, x: arm.x * dir};
};

export type ArmState = {x: number; y: number; hand: HandShape};
export type FigureState = {
  face: Face;
  yaw: number;
  pitch: number;
  roll: number;
  gazeX: number;
  gazeY: number;
  eyes: number; // множитель моргания
  talk: number;
  round: number; // округлость губ: меняется от слога к слогу
  left: ArmState;
  right: ArmState;
  item: Item;
  itemSide: -1 | 1;
  wear: Wear;
  frozen: boolean;
  breath: number;
  squash: number;
  lean: number;
  step: number | null; // фаза шага, пока персонаж идёт
};

const ENTER_FRAMES = 26;
type Presence = {dx: number; pop: number; walking: boolean};
const arrive = (actor: Actor, frame: number): Presence => {
  const t = (frame - actor.enterAt) / ENTER_FRAMES;
  if (actor.enter === 'none') return {dx: 0, pop: 1, walking: false};
  if (actor.enter === 'pop') return {dx: 0, pop: t <= 0 ? 0 : backOut(t * 2), walking: false};
  const from = actor.enter === 'left' ? -1 : 1;
  return {dx: from * 760 * (1 - inOut(t)), pop: 1, walking: t > 0 && t < 1};
};
// Вход в кадр, а если задан, то и уход: шагом за край или схлопыванием на месте
export const entrance = (actor: Actor, frame: number): Presence => {
  if (actor.leave === 'none' || frame < actor.leaveAt) return arrive(actor, frame);
  const t = (frame - actor.leaveAt) / ENTER_FRAMES;
  if (actor.leave === 'pop') return {dx: 0, pop: 1 - inOut(t * 2), walking: false};
  const to = actor.leave === 'left' ? -1 : 1;
  return {dx: to * 760 * inOut(t), pop: t >= 1 ? 0 : 1, walking: t < 1};
};

const currentKey = (keys: readonly ActorKey[], frame: number): ActorKey => keys.reduce((found, k) => (frame >= k.t ? k : found), keys[0]);

export const ampOf = (voices: readonly Voice[], id: string, frame: number): number => {
  const v = voices.find((x) => x.speaker === id && frame >= x.start && frame < x.end);
  if (!v) return 0;
  const at = frame - v.start;
  const i = Math.floor(at);
  const [a, b] = [v.amp[i] ?? 0, v.amp[i + 1] ?? 0];
  return a + (b - a) * (at - i);
};

export const figureAt = (actor: Actor, voices: readonly Voice[], frame: number, seed: number): FigureState => {
  const {keys} = actor;
  const now = currentKey(keys, frame);
  const frozen = now.mood === 'frozen';
  const clock = frozen ? now.t : frame; // «зависший» персонаж не дышит и не моргает
  const talk = frozen ? 0 : ampOf(voices, actor.id, frame);
  const energy = [0, 2, 4, 6, 8].reduce((s, d) => s + ampOf(voices, actor.id, frame - d), 0) / 5;

  const face = Object.fromEntries(FACE_KEYS.map((name) => [name, follow(keys, frame, (k) => faceOf(k.mood)[name], 0, 9, easeOut)])) as Face;
  const wave = now.pose === 'wave' ? Math.sin(clock * 0.42) * 34 : 0;
  const arm = (side: -1 | 1): ArmState => {
    const lag = side === facing(now) ? 0 : 2;
    const lead = side === facing(now);
    const beat = Math.sin(clock * 0.33 + side) * energy;
    return {
      x: follow(keys, frame, (k) => armSide(k, side).x, lag, 13, backOut) + (lead ? wave : 0) + side * beat * 8,
      y: follow(keys, frame, (k) => armSide(k, side).y, lag, 13, backOut) - Math.abs(beat) * 22 + Math.sin(clock * 0.07 + side) * 3,
      hand: armSide(now, side).hand,
    };
  };
  // Любая смена позы или эмоции толкает тело: короткая затухающая пружина
  const squash = keys.slice(1).reduce((s, k) => {
    const dt = frame - k.t;
    return dt > 0 && dt < 30 ? s + Math.sin(dt * 0.55) * Math.exp(-dt / 6.5) * 0.055 : s;
  }, 0);
  const jitterX = (hash(seed + Math.floor(clock / 46)) - 0.5) * 0.16;
  const turn = follow(keys, frame, (k) => k.look, 3, 12, backOut);
  const walk = entrance(actor, frame);
  return {
    face,
    yaw: turn * 0.52 + Math.sin(clock * 0.045 + seed) * 0.035,
    pitch: Math.sin(clock * 0.06 + seed * 2) * 0.02 - energy * 0.05,
    roll: face.roll * (turn < 0 ? -1 : 1) + Math.sin(clock * 0.05 + seed) * 1.1 + Math.sin(clock * 0.24) * energy * 2.6,
    gazeX: follow(keys, frame, (k) => k.look, 0, 5, easeOut) * 0.75 + jitterX,
    gazeY: (hash(seed + 9 + Math.floor(clock / 46)) - 0.5) * 0.1,
    eyes: frozen ? 1 : blink(clock, seed + 3),
    talk,
    round: hash(seed + Math.floor(frame / 4)) * 0.5 + hash(seed + Math.floor(frame / 4) + 1) * 0.5,
    left: arm(-1),
    right: arm(1),
    item: now.item,
    itemSide: facing(now) as -1 | 1,
    wear: now.wear,
    frozen,
    breath: Math.sin(clock * 0.075 + seed),
    squash,
    lean: follow(keys, frame, (k) => (k.mood === 'scared' || k.mood === 'suspicious' ? -k.look * 3 : k.look * 1.6), 0, 14, backOut),
    step: walk.walking ? frame * 0.42 : null,
  };
};
