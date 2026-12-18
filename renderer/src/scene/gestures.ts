/* eslint-disable ts-patterns/no-magic-numbers -- позы рук и корпуса: координаты кистей и углы наклона — данные хореографии */
// Жесты человека: у каждой эмоции своя поза рук и корпуса, между позами — плавный переход,
// поверх — живое движение: руки отбивают ударные слоги, кулаки стучат по столу, ладони машут.
import {ampAt, beatAt, clamp01, hash, type Placed, type Vec3} from '../layout';
import type {Beat, Emotion} from '../types';

// Кисти заданы в системе тела: x — наружу от середины (для левой руки зеркалится), y — вверх от столешницы,
// z — вперёд к ноутбуку. lean — наклон корпуса вперёд, shrug — плечи вверх (минус — опущены)
type Stance = {r: Vec3; l: Vec3; lean: number; shrug: number};

const REST_HAND: Vec3 = [0.12, 0.045, 0.31];
const REST: Stance = {r: REST_HAND, l: REST_HAND, lean: 0, shrug: 0};

const STANCES = {
  rest: REST,
  explain: {r: [0.2, 0.2, 0.3], l: REST_HAND, lean: 0.08, shrug: 0},
  shrug: {r: [0.27, 0.15, 0.2], l: [0.27, 0.15, 0.2], lean: -0.03, shrug: 1},
  hands_up: {r: [0.25, 0.4, 0.2], l: [0.25, 0.4, 0.2], lean: -0.1, shrug: 0.6},
  pound: {r: [0.15, 0.14, 0.27], l: [0.16, 0.14, 0.26], lean: 0.16, shrug: 0.3},
  chin: {r: [0.05, 0.285, 0.2], l: REST_HAND, lean: 0.1, shrug: 0},
  cheek: {r: [0.14, 0.33, 0.16], l: REST_HAND, lean: 0.12, shrug: -0.6},
  cheer: {r: [0.22, 0.36, 0.25], l: [0.22, 0.36, 0.25], lean: -0.05, shrug: 0.4},
  whisper: {r: [0.08, 0.34, 0.21], l: REST_HAND, lean: 0.16, shrug: 0.2},
  listen: {r: [0.13, 0.05, 0.3], l: [0.11, 0.045, 0.31], lean: 0.04, shrug: 0},
} as const satisfies Record<string, Stance>;

type StanceName = keyof typeof STANCES;

// Говорящий жестикулирует по эмоции; в нейтральной реплике жест выбирается по биту, чтобы реплики не были одинаковыми
const SPEAKING: Record<Emotion, readonly StanceName[]> = {
  neutral: ['explain', 'shrug', 'explain'],
  happy: ['cheer', 'explain'],
  angry: ['pound'],
  sad: ['cheek'],
  surprised: ['hands_up'],
  suspicious: ['chin'],
  whisper: ['whisper'],
};
// Слушатель реагирует сдержаннее
const LISTENING: Record<Emotion, StanceName> = {
  neutral: 'listen',
  happy: 'listen',
  angry: 'shrug',
  sad: 'listen',
  surprised: 'hands_up',
  suspicious: 'listen',
  whisper: 'listen',
};

const stanceOf = (me: Placed, beat: Beat | undefined): Stance => {
  if (!beat) return REST;
  if (beat.speaker === me.id) {
    const options = SPEAKING[beat.emotion];
    return STANCES[options[Math.floor(hash(beat.start) * options.length)]];
  }
  if ((beat.focus || beat.speaker) === '') return REST;
  // Удивление слушателя — короткий всплеск: руки взлетают и опускаются, а не висят всю реплику
  return beat.emotion === 'surprised' ? STANCES.shrug : STANCES[LISTENING[beat.emotion]];
};

const WINDOW = 11; // кадров на переход между позами в каждую сторону: позы меняются неторопливо
const SAMPLES = 11;
const KERNEL = Array.from({length: SAMPLES}, (_, i) => {
  const at = ((i + 1) / (SAMPLES + 1)) * 2 - 1;
  return {at, weight: 0.5 * (1 + Math.cos(Math.PI * at))};
});
const SUM = KERNEL.reduce((s, k) => s + k.weight, 0);

const mixV = (acc: Vec3, v: Vec3, w: number): Vec3 => [acc[0] + v[0] * w, acc[1] + v[1] * w, acc[2] + v[2] * w];

export type Hands = {r: Vec3; l: Vec3; lean: number; shrug: number; sway: number};

export const handsOf = (me: Placed, beats: readonly Beat[], frame: number): Hands => {
  const last = beats.at(-1);
  const at = (f: number) => beatAt(beats, Math.max(0, f)) ?? last;
  const base = KERNEL.reduce<Stance>(
    (acc, k) => {
      const s = stanceOf(me, at(frame + k.at * WINDOW));
      const w = k.weight / SUM;
      return {r: mixV(acc.r, s.r, w), l: mixV(acc.l, s.l, w), lean: acc.lean + s.lean * w, shrug: acc.shrug + s.shrug * w};
    },
    {r: [0, 0, 0], l: [0, 0, 0], lean: 0, shrug: 0},
  );
  const beat = at(frame);
  const speaking = beat?.speaker === me.id;
  const t = beat ? frame - beat.start : 0;
  // Ударные слоги: громкость выше её собственного среднего — кисть коротко подпрыгивает
  const amp = speaking ? ampAt(beat, frame) : 0;
  const ampAvg = speaking ? (ampAt(beat, frame - 4) + ampAt(beat, frame - 8) + ampAt(beat, frame + 4)) / 3 : 0;
  const accent = clamp01((amp - ampAvg) * 3);
  const talk = speaking ? clamp01(t / 6) * clamp01((beat.end - frame) / 6) : 0;
  const pound = speaking && beat.emotion === 'angry' ? -Math.abs(Math.sin(t * 0.42)) * 0.1 * talk : 0;
  const wave = speaking && beat.emotion === 'happy' ? Math.sin(t * 0.38) * 0.035 * talk : 0;
  // руки не замирают в позе: медленно «плавают» с разной частотой, пока человек говорит
  const float = (k: number) => Math.sin(frame * (0.08 + k * 0.02) + k * 2.1) * 0.016 * talk;
  return {
    r: [base.r[0] + wave + float(1), base.r[1] + accent * 0.075 * talk + pound + float(2), base.r[2] + float(3)],
    l: [base.l[0] - wave + float(4), base.l[1] + pound * 0.8 + accent * 0.03 * talk + float(5), base.l[2]],
    lean: base.lean + accent * 0.025,
    shrug: base.shrug,
    // корпус чуть раскачивается, пока человек говорит
    sway: Math.sin(frame * 0.09 + hash(me.id.length) * 6) * 0.03 * talk,
  };
};

// Двухзвенная рука: по плечу и кисти находится локоть, локоть уходит наружу и вниз, как у живого человека
export const elbowOf = (shoulder: Vec3, hand: Vec3, side: 1 | -1, upper: number, fore: number): Vec3 => {
  const d: Vec3 = [hand[0] - shoulder[0], hand[1] - shoulder[1], hand[2] - shoulder[2]];
  const len = Math.max(1e-4, Math.hypot(...d));
  const reach = Math.min(len, (upper + fore) * 0.999);
  const dir: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
  const a = (upper * upper - fore * fore + reach * reach) / (2 * reach);
  const h = Math.sqrt(Math.max(0, upper * upper - a * a));
  const pole: Vec3 = [side * 0.7, -0.7, -0.15];
  const dot = pole[0] * dir[0] + pole[1] * dir[1] + pole[2] * dir[2];
  const perp: Vec3 = [pole[0] - dir[0] * dot, pole[1] - dir[1] * dot, pole[2] - dir[2] * dot];
  const pl = Math.max(1e-4, Math.hypot(...perp));
  return [
    shoulder[0] + dir[0] * a + (perp[0] / pl) * h,
    shoulder[1] + dir[1] * a + (perp[1] / pl) * h,
    shoulder[2] + dir[2] * a + (perp[2] / pl) * h,
  ];
};
