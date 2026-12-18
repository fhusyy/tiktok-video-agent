import type {Beat, Character} from './types';

export type Vec3 = readonly [number, number, number];

// Мир: верх стола — y = 0, ноутбук в центре, человек сидит перед столом (z > 0) лицом к ноутбуку.
const LAPTOP_Z = -0.05;
const HUMAN_Z = 0.92;
export const LAPTOP_POS: Vec3 = [0, 0, LAPTOP_Z];
export const HUMAN_POS: Vec3 = [0, 0, HUMAN_Z];
export const HUMAN_HEAD_Y = 0.42;
// Высота «лица» над столом: на неё целится камера крупного плана
const CUBE_FACE_Y = 0.14;
const ROBOT_FACE_Y = 0.22;
// Доля поворота «к человеку»: 1 — смотрят прямо на него, 0 — строго вперёд
const TURN_TO_HUMAN = 0.6;

const SLOT_LEFT_X = -0.37;
const SLOT_LEFT_Z = 0.1;
const SLOT_RIGHT_X = 0.39;
const SLOT_RIGHT_Z = 0.12;
const SLOT_FAR_X = -0.78;
const SLOT_FAR_Z = 0.18;
const DESK_SLOTS: readonly Vec3[] = [
  [SLOT_LEFT_X, 0, SLOT_LEFT_Z],
  [SLOT_RIGHT_X, 0, SLOT_RIGHT_Z],
  [SLOT_FAR_X, 0, SLOT_FAR_Z],
];

const HUMAN_KIND = 'human';

export type Placed = Character & {pos: Vec3; baseYaw: number; head: Vec3};

const placeMascot = (c: Character, slot: number): Placed => {
  const pos = DESK_SLOTS[Math.min(slot, DESK_SLOTS.length - 1)];
  const baseYaw = Math.atan2(HUMAN_POS[0] - pos[0], HUMAN_POS[2] - pos[2]) * TURN_TO_HUMAN;
  const faceY = c.kind === 'robot' ? ROBOT_FACE_Y : CUBE_FACE_Y;
  return {...c, pos, baseYaw, head: [pos[0], pos[1] + faceY, pos[2]]};
};

export const placeCharacters = (chars: readonly Character[]): Placed[] =>
  chars.reduce<{placed: Placed[]; slot: number}>(
    ({placed, slot}, c) =>
      c.kind === HUMAN_KIND
        ? {placed: [...placed, {...c, pos: HUMAN_POS, baseYaw: Math.PI, head: [HUMAN_POS[0], HUMAN_HEAD_Y, HUMAN_POS[2]]}], slot}
        : {placed: [...placed, placeMascot(c, slot)], slot: slot + 1},
    {placed: [], slot: 0},
  ).placed;

export const beatAt = (beats: readonly Beat[], frame: number): Beat | undefined =>
  beats.find((b) => frame >= b.start && frame < b.end);

export const ampAt = (beat: Beat | undefined, frame: number): number => {
  const at = beat ? frame - beat.start : -1;
  const i = Math.floor(at);
  const [a = 0, b = 0] = beat && at >= 0 ? [beat.amp[i], beat.amp[i + 1]] : [];
  return a + (b - a) * (at - i);
};

// Детерминированный псевдослучайный шум (классический sin-hash): дыхание, моргание, покачивание камеры
const HASH_FREQ = 127.1;
const HASH_PHASE = 311.7;
const HASH_SCALE = 43758.5453;
export const hash = (n: number) => {
  const x = Math.sin(n * HASH_FREQ + HASH_PHASE) * HASH_SCALE;
  return x - Math.floor(x);
};

const BLINK_MIN_PERIOD = 70;
const BLINK_PERIOD_SPREAD = 50;
const BLINK_FRAMES = 7;
const BLINK_DEPTH = 0.94;
export const blink = (frame: number, seed: number) => {
  const period = BLINK_MIN_PERIOD + Math.floor(hash(seed) * BLINK_PERIOD_SPREAD);
  const t = (frame + Math.floor(hash(seed + 1) * period)) % period;
  return t < BLINK_FRAMES ? 1 - Math.sin((t / BLINK_FRAMES) * Math.PI) * BLINK_DEPTH : 1;
};

const HALF = 0.5;
const QUAD = 2;
export const easeInOut = (t: number) => (t < HALF ? QUAD * t * t : 1 - Math.pow(-QUAD * t + QUAD, QUAD) / QUAD);
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
