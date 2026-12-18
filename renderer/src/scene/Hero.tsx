/* eslint-disable ts-patterns/no-magic-numbers -- модель героя: пропорции, координаты частей, цвета и черты лица — данные модели */
// Герой в духе рисованных 3D-историй: большая круглая светлая голова, лицо нарисовано плоскими линиями,
// короткая стрижка под машинку, вязаный свитер. Руки двигаются жестами (gestures.ts), корпус наклоняется и раскачивается.
import {useMemo} from 'react';
import * as THREE from 'three';
import {blink, hash, type Placed, type Vec3} from '../layout';
import type {Beat} from '../types';
import type {Face, Pose} from './animation';
import {mouthShape} from './faces';
import {elbowOf, handsOf} from './gestures';
import {Ball, Box, capGeometry, Hull, Limb, Skin, spun, type V3} from './soft';
import {makeCanvas} from './textures';

const HEAD_SKIN = '#f7efe6';
const HAIR = '#3b2a24';
const KNIT = '#d9a03c';
const KNIT_DARK = '#b98330';
const JEANS = '#3a4660';
const CHAIR = '#a56f48';
const INK = '#1b1416';

const HEAD_R: V3 = [0.15, 0.143, 0.146];
const HEAD_Y = 0.43;
const UNIT = {a: 1, b: 1, c: 1, n: 2} as const;
// Шапка волос наклонена назад: спереди линия волос над бровями, сзади и по бокам волосы спускаются ниже
// Стрижка под машинку: тонкий тёмный слой по форме черепа. Спереди линия волос над бровями, сзади до шеи
const HAIR_CAP = {blob: UNIT, up: 1, tilt: 0.45, angle: 1.62, thick: 0.035} as const;

// Щетина: тёмная основа и мелкая светлая точка, чтобы короткие волосы не выглядели гладкой шапочкой
const buzzTexture = () => {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = HAIR;
  g.fillRect(0, 0, 256, 256);
  Array.from({length: 1400}, (_, i) => {
    g.fillStyle = i % 3 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
    g.fillRect(hash(i) * 256, hash(i + 5000) * 256, 2, 2);
    return null;
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  return t;
};

// ---------- Плоское лицо: рисуется на холсте и натягивается на передний сегмент головы ----------
const FACE_SPAN = 1.8; // угловой размер сегмента, рад
const FACE_PX = 1024;
const PX = FACE_PX / FACE_SPAN; // пикселей на радиан
const px = (rad: number) => FACE_PX / 2 + rad * PX;
const py = (rad: number) => FACE_PX / 2 - rad * PX;

const makeFace = () => {
  const [canvas, g] = makeCanvas(FACE_PX, FACE_PX);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  // Глаза — маленькие тёмные овалы под тяжёлым верхним веком: по умолчанию взгляд невозмутимый, полуприкрытый
  const eye = (side: 1 | -1, face: Face, open: number, gaze: number) => {
    const w = 0.058 * PX;
    const h = 0.078 * PX * (open > 1.05 ? open : 1);
    const happy = Math.max(0, face.smile - 0.6) * 2.5;
    g.save();
    g.translate(px(side * 0.31), py(0.02));
    if (happy > 0.5) {
      g.lineWidth = 0.045 * PX;
      g.beginPath();
      g.arc(0, 0.03 * PX, w * 1.2, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      g.restore();
      return;
    }
    g.save();
    g.translate(gaze * 0.03 * PX, 0);
    g.beginPath();
    g.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // веко: открытость 1 — прикрыто на треть (фирменный «уставший» взгляд), удивление открывает полностью
    const shown = Math.max(0.08, Math.min(1, open > 1.05 ? 1 : open * 0.68));
    const lidY = -h + (1 - shown) * 2 * h;
    // наклон века: злость опускает внутренний угол, грусть поднимает
    const slant = Math.max(-0.1, Math.min(0.1, face.browAngle * 0.25)) * PX;
    g.fillStyle = HEAD_SKIN;
    g.beginPath();
    g.moveTo(-w * 1.7, -h * 1.8);
    g.lineTo(w * 1.7, -h * 1.8);
    g.lineTo(w * 1.7, lidY - side * slant);
    g.lineTo(-w * 1.7, lidY + side * slant);
    g.closePath();
    g.fill();
    g.fillStyle = INK;
    if (shown < 0.97) {
      g.lineWidth = 0.03 * PX;
      g.beginPath();
      g.moveTo(-w * 1.3, lidY + side * slant * 0.76);
      g.lineTo(w * 1.3, lidY - side * slant * 0.76);
      g.stroke();
    }
    g.restore();
  };
  // Брови — короткие толстые штрихи. Поворот ограничен: даже в злости они остаются над глазами
  const brow = (side: 1 | -1, face: Face) => {
    const lift = (face.browLift * 5 + (side > 0 ? face.browAsym * 5 : 0)) * PX;
    g.save();
    g.translate(px(side * 0.31), py(0.24) - lift);
    g.rotate(-side * Math.max(-0.3, Math.min(0.3, face.browAngle * 0.6)));
    g.lineWidth = 0.065 * PX;
    g.beginPath();
    g.moveTo(-0.1 * PX, 0);
    g.lineTo(0.1 * PX, 0);
    g.stroke();
    g.restore();
  };
  const paint = (face: Face, open: number, amp: number, gaze: number) => {
    g.clearRect(0, 0, FACE_PX, FACE_PX);
    g.fillStyle = INK;
    g.strokeStyle = INK;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // румянец мягкими пятнами
    [-1, 1].forEach((side) => {
      const grad = g.createRadialGradient(px(side * 0.52), py(-0.15), 0, px(side * 0.52), py(-0.15), 0.13 * PX);
      grad.addColorStop(0, `rgba(255,128,120,${0.25 + face.blush * 0.35})`);
      grad.addColorStop(1, 'rgba(255,128,120,0)');
      g.fillStyle = grad;
      g.fillRect(px(side * 0.52) - 0.15 * PX, py(-0.15) - 0.15 * PX, 0.3 * PX, 0.3 * PX);
    });
    g.fillStyle = INK;
    eye(1, face, open, gaze);
    eye(-1, face, open, gaze);
    brow(1, face);
    brow(-1, face);
    const {upper, lower, tongue} = mouthShape(face.smile, Math.max(face.jaw * 0.6, amp));
    const mw = 0.34 * PX;
    const mx = px(0);
    const my = py(-0.33);
    const shape = (pts: readonly (readonly [number, number])[]) => pts.forEach(([x, y]) => g.lineTo(mx + x * mw, my - y * mw));
    g.beginPath();
    shape(upper);
    shape([...lower].reverse());
    g.closePath();
    g.fillStyle = '#5c1c22';
    g.fill();
    g.save();
    g.clip();
    g.beginPath();
    shape(tongue.top);
    shape([...tongue.bottom].reverse());
    g.closePath();
    g.fillStyle = '#e0656a';
    g.fill();
    g.restore();
    g.lineWidth = 0.026 * PX;
    g.strokeStyle = INK;
    g.beginPath();
    shape(upper);
    shape([...lower].reverse());
    g.closePath();
    g.stroke();
    tex.needsUpdate = true;
  };
  return {tex, paint};
};

const faceGeometry = new THREE.SphereGeometry(1.004, 48, 48, Math.PI / 2 - FACE_SPAN / 2, FACE_SPAN, Math.PI / 2 - FACE_SPAN / 2, FACE_SPAN);
const headGeometry = new THREE.SphereGeometry(1, 48, 36);

const HeroHead = ({face, amp, open, gaze}: {face: Face; amp: number; open: number; gaze: number}) => {
  const drawn = useMemo(makeFace, []);
  const buzz = useMemo(buzzTexture, []);
  drawn.paint(face, open, amp, gaze);
  return (
    <group scale={HEAD_R}>
      <mesh geometry={headGeometry} castShadow receiveShadow>
        <Skin color={HEAD_SKIN} />
      </mesh>
      <Hull geometry={headGeometry} />
      <mesh geometry={faceGeometry}>
        <meshToonMaterial map={drawn.tex} transparent depthWrite={false} />
      </mesh>
      {/* кромка шапки сходит на нет у самой кожи: без небольшого запаса голова проступает сквозь край «пилой» */}
      <group scale={1.015}>
        <mesh geometry={capGeometry(HAIR_CAP)} castShadow>
          <meshToonMaterial map={buzz} color="#ffffff" />
        </mesh>
        <Hull geometry={capGeometry(HAIR_CAP)} />
      </group>
    </group>
  );
};

// Вязка: вертикальные косички-резинки на свитере
const knitTexture = () => {
  const [c, g] = makeCanvas(256, 64);
  g.fillStyle = KNIT;
  g.fillRect(0, 0, 256, 64);
  Array.from({length: 32}, (_, i) => {
    g.fillStyle = i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.07)';
    g.fillRect(i * 8, 0, 4, 64);
    return null;
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 4);
  return t;
};

// Силуэт свитера: уже, чем раньше — голова крупная, плечи узкие, как у мультяшного героя
const TORSO = [[0, -0.2], [0.1, -0.2], [0.13, -0.17], [0.132, -0.04], [0.136, 0.08], [0.13, 0.15], [0.09, 0.2], [0.05, 0.225], [0, 0.23]] as const;

const SeatedLegs = () => (
  <group>
    {[-0.07, 0.07].map((x) => (
      <group key={x}>
        <Limb a={[x, -0.22, 0.02]} b={[x, -0.235, 0.31]} r={0.05} color={JEANS} />
        <Limb a={[x, -0.235, 0.31]} b={[x, -0.68, 0.34]} r={0.044} color={JEANS} />
        <Ball p={[x, -0.752, 0.38]} r={[0.048, 0.042, 0.09]} color="#f6f4ef" />
        <Box p={[x, -0.785, 0.38]} s={[0.096, 0.026, 0.19]} round={0.012} color="#c9483f" />
      </group>
    ))}
    <Box p={[0, -0.31, 0]} s={[0.4, 0.05, 0.38]} round={0.024} color={CHAIR} />
    <Box p={[0, 0, -0.2]} s={[0.32, 0.24, 0.035]} round={0.017} color={CHAIR} />
    {[-0.13, 0.13].map((x) => (
      <Limb key={x} a={[x, -0.3, -0.18]} b={[x, 0.02, -0.2]} r={0.014} color={CHAIR} />
    ))}
    {[[-0.16, -0.15], [0.16, -0.15], [-0.16, 0.15], [0.16, 0.15]].map(([x, z]) => (
      <Limb key={`${x}/${z}`} a={[x, -0.32, z]} b={[x * 1.15, -0.785, z * 1.15]} r={0.016} color={CHAIR} />
    ))}
  </group>
);

const UPPER = 0.165;
const FORE = 0.17;
const SHOULDER: Vec3 = [0.115, 0.165, 0.0];

const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

const rotX = ([x, y, z]: Vec3, a: number): Vec3 => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];

const Arm = ({side, hand, lean, shrug}: {side: 1 | -1; hand: Vec3; lean: number; shrug: number}) => {
  const shoulder = rotX([side * SHOULDER[0], SHOULDER[1] + shrug * 0.018, SHOULDER[2]], lean);
  const h: Vec3 = [side * hand[0], hand[1], hand[2]];
  const elbow = elbowOf(shoulder, h, side, UPPER, FORE);
  return (
    <group>
      {/* рукав у плеча, дальше рука-палочка и круглая кисть, как у рисованного героя */}
      <Limb a={[...shoulder]} b={[...mid(shoulder, elbow)]} r={0.032} color={KNIT} />
      <Limb a={[...shoulder]} b={[...elbow]} r={0.014} color={INK} />
      <Limb a={[...elbow]} b={[...h]} r={0.013} color={INK} />
      <Ball p={[h[0], h[1], h[2]]} r={0.024} color={HEAD_SKIN} />
    </group>
  );
};

type HeroProps = {c: Placed; pose: Pose; frame: number; seed: number; beats: readonly Beat[]};

export const Hero = ({c, pose, frame, seed, beats}: HeroProps) => {
  const open = blink(frame, seed) * pose.face.eyeOpen;
  const hands = handsOf(c, beats, frame);
  const knit = useMemo(knitTexture, []);
  // голова поворачивается сама, корпус догоняет её на треть: движение идёт волной, а не целиком
  const headYaw = Math.max(-0.55, Math.min(0.55, pose.yaw - c.baseYaw));
  const torsoYaw = headYaw * 0.3 + hands.sway;
  const lean = hands.lean + pose.kick * 0.03;
  const breathe = 1 + (pose.stretch - 1) * 0.4;
  const neck = rotX([0, HEAD_Y, 0], lean);
  return (
    <group>
      <SeatedLegs />
      <group rotation={[lean, torsoYaw, hands.sway * 0.5]} scale={[1, breathe, 1]}>
        <group scale={[1, 1, 0.8]}>
          <mesh geometry={spun('hero-torso', TORSO)} castShadow receiveShadow>
            <meshToonMaterial map={knit} color="#ffffff" />
          </mesh>
          <Hull geometry={spun('hero-torso', TORSO)} />
        </group>
        {/* высокий вязаный ворот */}
        <mesh position={[0, 0.24, 0]} castShadow>
          <cylinderGeometry args={[0.058, 0.07, 0.05, 32]} />
          <Skin color={KNIT_DARK} />
        </mesh>
      </group>
      <group rotation={[0, torsoYaw, 0]}>
        <Arm side={1} hand={hands.r} lean={lean} shrug={hands.shrug} />
        <Arm side={-1} hand={hands.l} lean={lean} shrug={hands.shrug} />
      </group>
      <group
        position={[neck[0], neck[1] + pose.y * 0.25 + hands.shrug * 0.01, neck[2]]}
        rotation={[pose.pitch + lean * 0.4, headYaw, pose.roll]}
        scale={[1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe)]}
      >
        <HeroHead face={pose.face} amp={pose.amp} open={open} gaze={pose.gaze} />
      </group>
    </group>
  );
};
