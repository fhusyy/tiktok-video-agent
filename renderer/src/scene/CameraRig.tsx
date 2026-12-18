import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {clamp01, hash, HUMAN_HEAD_Y, HUMAN_POS, type Placed, type Vec3} from '../layout';
import type {LocationName, Shot} from '../types';
import {Lens} from './Lens';

// aperture — насколько открыта диафрагма: чем больше, тем сильнее размыто всё вне фокуса
type Framing = {from: Vec3; look: Vec3; focus: Vec3; fov: number; aperture: number};

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/* eslint-disable ts-patterns/no-magic-numbers -- раскадровка: позиции камеры, точки взгляда и фокуса для каждого плана — данные сцены */
// Кадр вертикальный: ширина видимой области в ~1.8 раза меньше высоты, поэтому камера стоит дальше, чем в 16:9
// Общий план — сбоку, чтобы голова человека не закрывала стол; «стол» — по диагонали, маскоты и ноутбук выстроены в глубину
// Общий план — на три четверти спереди, из-за ноутбука: лицо героя видно, за ним комната
// Камера выше маскотов: они не перекрывают лицо героя
const WIDE: Framing = {from: [1.05, 1.2, -1.15], look: [0, 0.16, 0.42], focus: [0, 0.3, 0.8], fov: 48, aperture: 0.45};
// Через плечо героя сверху: маскоты смотрят на человека, значит, их лица видно с его стороны
const DESK: Framing = {from: [-0.6, 1.5, 1.7], look: [0.02, 0.06, 0.05], focus: [0, 0.1, 0.1], fov: 40, aperture: 0.6};
// Камера ниже, чем раньше: клавиатура уходит в ракурс, экран занимает больше кадра
const SCREEN: Framing = {from: [0.12, 0.3, 0.82], look: [0, 0.15, -0.1], focus: [0, 0.15, -0.1], fov: 36, aperture: 0.9};
const HUMAN_HEAD: Vec3 = [HUMAN_POS[0], HUMAN_HEAD_Y, HUMAN_POS[2]];
// Крупный план: макушка с запасом, ниже лица — грудь под субтитры
const HUMAN_CLOSE: Framing = {from: [0.12, 0.5, 0.0], look: add(HUMAN_HEAD, [0, -0.035, 0]), focus: add(HUMAN_HEAD, [0, 0, -0.1]), fov: 38, aperture: 1.1};
// Средний план: по пояс, сверху из-за ноутбука — над головами маскотов
const HUMAN_MEDIUM: Framing = {from: [0.3, 0.78, -0.5], look: add(HUMAN_HEAD, [0, -0.2, 0]), focus: add(HUMAN_HEAD, [0, -0.05, -0.1]), fov: 44, aperture: 0.8};
const MASCOT_MEDIUM_SCALE = 1.9;
// Врезки предметов: крупно одна вещь на столе, всё остальное в мягком размытии. Позиции — из декораций комнаты
const INSERT_OFFSET: Vec3 = [0.14, 0.1, 0.42];
const INSERT_LOOK: Vec3 = [0, 0.07, 0];
const INSERTS: Partial<Record<LocationName, Record<string, Vec3>>> = {
  cozy_room: {lamp: [-0.82, 0.32, -0.18], glass: [1.02, -0.02, 0.18], pencils: [0.82, 0.04, -0.3], books: [-1.0, 0, 0.32], plant: [1.08, 0.05, -0.32], notes: [0.66, -0.04, 0.39]},
  night_room: {lamp: [-0.85, 0.35, -0.28], mug: [0.75, 0, -0.25]},
};
const MASCOT_CAM_OFFSET: Vec3 = [0.12, 0.08, 0.95];
// Взгляд ниже лица: персонаж уходит в верхнюю часть кадра, снизу остаётся место под субтитры
const MASCOT_LOOK_OFFSET: Vec3 = [0, -0.08, 0];
const MASCOT_FOCUS_OFFSET: Vec3 = [0, 0, 0.07];
const MASCOT_FOV = 34;
const MASCOT_APERTURE = 1.2;

// Сила отражений окружения: ночью слабее, иначе лак светится сам по себе
const REFLECTIONS: Record<LocationName, number> = {cozy_room: 0.3, night_room: 0.22, office: 0.4, kitchen: 0.35, street: 0.45};
/* eslint-enable ts-patterns/no-magic-numbers */

const PUSH_IN = 0.08; // доля пути к объекту, на которую камера наезжает за план
const ORBIT = 0.035; // боковой проезд за план, м на метр расстояния
const SETTLE_FRAMES = 12; // после склейки камера не стоит мёртво, а мягко «доезжает» до плана
const SETTLE = 0.035;
const SETTLE_POWER = 3;
const SWAY = 0.0032; // «ручная» камера: амплитуда покачивания
const SWAY_SPEED = 0.028;
const SWAY_WAVES: readonly Vec3[] = [
  [1, 0, 0],
  [2.3, 1.1, 0.45],
  [3.9, 2.7, 0.2],
]; // [частота, фаза, вес]: некратные волны складываются в живое движение
const SWAY_Y_RATIO = 0.7;
const NEAR_PLANE = 0.05; // крупные планы снимаются в 30-40 см от персонажа

const insertOf = (target: string, location: LocationName): Framing | undefined => {
  const at = INSERTS[location]?.[target];
  return (
    at && {from: add(at, INSERT_OFFSET), look: add(at, INSERT_LOOK), focus: add(at, INSERT_LOOK), fov: 32, aperture: 1.0}
  );
};

const framingOf = (shot: Shot, placed: readonly Placed[], location: LocationName): Framing => {
  const who = placed.find((c) => c.id === shot.target);
  const mascot: Framing | undefined = who && {
    from: add(who.head, MASCOT_CAM_OFFSET),
    look: add(who.head, MASCOT_LOOK_OFFSET),
    focus: add(who.head, MASCOT_FOCUS_OFFSET),
    fov: MASCOT_FOV,
    aperture: MASCOT_APERTURE,
  };
  const isHuman = who?.kind === 'human';
  const closeup = isHuman ? HUMAN_CLOSE : mascot;
  const mascotMedium: Framing | undefined = who && {
    ...(mascot as Framing),
    from: add(who.head, MASCOT_CAM_OFFSET.map((v) => v * MASCOT_MEDIUM_SCALE) as unknown as Vec3),
  };
  const medium = isHuman ? HUMAN_MEDIUM : mascotMedium;
  const byName: Record<Shot['name'], Framing | undefined> = {
    wide: WIDE,
    desk: DESK,
    screen: SCREEN,
    closeup,
    medium,
    insert: insertOf(shot.target, location),
  };
  return byName[shot.name] ?? DESK;
};

const wave = (frame: number, phase: number) =>
  SWAY_WAVES.reduce((sum, [speed, shift, weight]) => sum + Math.sin(frame * SWAY_SPEED * speed + phase + shift) * weight, 0);

type Props = {shots: Shot[]; placed: Placed[]; frame: number; total: number; light: number; location: LocationName};

export const CameraRig = ({shots, placed, frame, total, light, location}: Props) => {
  const {camera} = useThree();
  const idx = shots.reduce((found, s, i) => (frame >= s.start ? i : found), 0);
  const shot = shots[idx];
  const end = shots[idx + 1]?.start ?? total;
  const local = frame - shot.start;
  // Ровный медленный проезд весь план: разгон и торможение внутри коротких планов читаются как рывки
  const t = clamp01(local / Math.max(1, end - shot.start));
  const settle = Math.pow(1 - clamp01(local / SETTLE_FRAMES), SETTLE_POWER) * SETTLE;
  const f = framingOf(shot, placed, location);
  const look = new THREE.Vector3(...f.look);
  const back = new THREE.Vector3(...f.from).sub(look);
  const side = new THREE.Vector3(back.z, 0, -back.x).multiplyScalar((idx % 2 ? 1 : -1) * ORBIT * (t - 1 / 2));
  const phase = hash(idx) * Math.PI;
  const cam = camera as THREE.PerspectiveCamera;
  cam.position
    .copy(look)
    .addScaledVector(back, 1 - PUSH_IN * t + settle)
    .add(side)
    .add(new THREE.Vector3(wave(frame, phase) * SWAY, wave(frame, phase + 1) * SWAY * SWAY_Y_RATIO, 0));
  cam.fov = f.fov;
  cam.near = NEAR_PLANE;
  cam.updateProjectionMatrix();
  cam.lookAt(look);
  const forward = look.clone().sub(cam.position).normalize();
  const focus = new THREE.Vector3(...f.focus).sub(cam.position).dot(forward);
  return <Lens focus={focus} aperture={f.aperture} light={light} reflections={REFLECTIONS[location]} />;
};
