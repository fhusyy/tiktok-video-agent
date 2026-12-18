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
const WIDE: Framing = {from: [2.2, 0.8, 1.15], look: [0, 0.14, 0.46], focus: [0, 0.2, 0.5], fov: 54, aperture: 0.35};
const DESK: Framing = {from: [-1.55, 0.55, 1.25], look: [0, 0.1, 0.1], focus: [-0.1, 0.1, 0.1], fov: 34, aperture: 0.7};
const SCREEN: Framing = {from: [0.14, 0.45, 0.8], look: [0, 0.14, -0.1], focus: [0, 0.14, -0.1], fov: 36, aperture: 0.9};
const HUMAN_HEAD: Vec3 = [HUMAN_POS[0], HUMAN_HEAD_Y, HUMAN_POS[2]];
const HUMAN_CLOSE: Framing = {from: [0.1, 0.5, 0.02], look: add(HUMAN_HEAD, [0, -0.07, 0]), focus: add(HUMAN_HEAD, [0, 0, -0.1]), fov: 40, aperture: 1.1};
const MASCOT_CAM_OFFSET: Vec3 = [0.12, 0.08, 0.95];
// Взгляд ниже лица: персонаж уходит в верхнюю часть кадра, снизу остаётся место под субтитры
const MASCOT_LOOK_OFFSET: Vec3 = [0, -0.08, 0];
const MASCOT_FOCUS_OFFSET: Vec3 = [0, 0, 0.07];
const MASCOT_FOV = 34;
const MASCOT_APERTURE = 1.2;

// Сила отражений окружения: ночью слабее, иначе лак светится сам по себе
const REFLECTIONS: Record<LocationName, number> = {night_room: 0.22, office: 0.4, kitchen: 0.35, street: 0.45};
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

const framingOf = (shot: Shot, placed: readonly Placed[]): Framing => {
  const who = placed.find((c) => c.id === shot.target);
  const isCloseup = shot.name === 'closeup' && who;
  const mascot: Framing | undefined = who && {
    from: add(who.head, MASCOT_CAM_OFFSET),
    look: add(who.head, MASCOT_LOOK_OFFSET),
    focus: add(who.head, MASCOT_FOCUS_OFFSET),
    fov: MASCOT_FOV,
    aperture: MASCOT_APERTURE,
  };
  const closeup = who?.kind === 'human' ? HUMAN_CLOSE : mascot;
  const byName: Record<Shot['name'], Framing> = {wide: WIDE, desk: DESK, screen: SCREEN, closeup: closeup ?? DESK};
  return isCloseup ? byName.closeup : byName[shot.name];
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
  const f = framingOf(shot, placed);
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
