/* eslint-disable ts-patterns/no-magic-numbers -- модели персонажей: размеры, координаты частей и цвета — данные моделей */
import {useMemo} from 'react';
import * as THREE from 'three';
import {FONT} from '../fonts';
import {blink, type Placed} from '../layout';
import type {Beat} from '../types';
import {poseOf, type Face, type Pose} from './animation';
import {Blush, Brows, Eyes, Mouth, mouthShape} from './faces';
import {Ball, BlobMesh, Box, capGeometry, Cyl, frontZ, Limb, Skin, spun, type Blob, type V3} from './soft';
import {glowTexture, makeCanvas} from './textures';

const shade = (hex: string, k: number) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

// Сжатие и вытягивание с сохранением объёма
const squashScale = (stretch: number): V3 => [1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch)];

type BodyProps = {c: Placed; pose: Pose; frame: number; seed: number};

// ---------- Кубик ----------
const CUBE: Blob = {a: 0.108, b: 0.092, c: 0.09, n: 5};

const Cube = ({c, pose, frame, seed}: BodyProps) => {
  const open = blink(frame, seed) * pose.face.eyeOpen;
  const dark = shade(c.color, 0.72);
  const ink = shade(c.color, 0.16);
  const wave = pose.gesture * 0.075;
  return (
    <group scale={squashScale(pose.stretch)}>
      {[[-0.06, -0.042], [0.06, -0.042], [-0.06, 0.045], [0.06, 0.045]].map(([x, z]) => (
        <Limb key={`${x}/${z}`} a={[x, 0.02, z]} b={[x, 0.06, z]} r={0.02} color={dark} />
      ))}
      <group position={[0, 0.14, 0]} rotation={[pose.pitch * 0.5, 0, 0]}>
        <BlobMesh p={[0, 0, 0]} blob={CUBE} color={c.color} rough={0.45} coat={0.35} />
        {[-1, 1].map((side) => (
          <Limb
            key={side}
            a={[side * 0.1, -0.012, 0.01]}
            b={[side * (0.134 + wave * 0.2), -0.034 + wave, 0.03]}
            r={0.0185}
            color={dark}
          />
        ))}
        <Limb a={[0.045, 0.08, 0]} b={[0.05, 0.128, 0]} r={0.0045} color="#3a3a42" />
        <Ball p={[0.05, 0.134, 0]} r={0.0125} color={c.color} coat={0.6} rough={0.3} />
        <Eyes blob={CUBE} y={0.013} dx={0.043} r={0.0155} tall={1.5} open={open} face={pose.face} />
        <Blush blob={CUBE} y={-0.024} dx={0.07} r={0.018} face={pose.face} color="#ff8f8f" />
        <Mouth blob={CUBE} y={-0.03} w={0.04} face={pose.face} amp={pose.amp} color={ink} />
        <Brows blob={CUBE} face={pose.face} y={0.05} dx={0.043} w={0.032} color={shade(c.color, 0.32)} />
      </group>
    </group>
  );
};

// ---------- Робот: лицо — экран, глаза и рот рисуются на холсте ----------
const FACE_W = 512;
const FACE_H = 340;
// Весь кадр проходит через тональную кривую объектива, поэтому светящиеся экраны задаются ярче единицы
const SCREEN_GAIN = new THREE.Color(1.7, 1.7, 1.7);

const makeRobotFace = (accent: string) => {
  const [canvas, g] = makeCanvas(FACE_W, FACE_H);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const eye = (x: number, dir: number, face: Face, open: number) => {
    const h = 46 * Math.max(0.08, open);
    const happy = Math.max(0, face.smile);
    g.save();
    g.translate(x, 138 - face.browLift * 1800);
    g.rotate(dir * face.browAngle * 0.7);
    g.beginPath();
    // При улыбке нижнее веко поднимается, и глаз плавно превращается в «^»
    g.moveTo(-28, happy * 12);
    g.bezierCurveTo(-28, -h * 1.3, 28, -h * 1.3, 28, happy * 12);
    g.bezierCurveTo(28, h * (1.3 - happy * 2.05), -28, h * (1.3 - happy * 2.05), -28, happy * 12);
    g.closePath();
    g.fill();
    g.lineWidth = 10;
    g.stroke();
    g.restore();
  };
  const paint = (face: Face, open: number, amp: number) => {
    g.clearRect(0, 0, FACE_W, FACE_H);
    const back = g.createLinearGradient(0, 0, 0, FACE_H);
    back.addColorStop(0, '#1b222c');
    back.addColorStop(1, '#0d1116');
    g.fillStyle = back;
    g.beginPath();
    g.roundRect(0, 0, FACE_W, FACE_H, 84);
    g.fill();
    g.strokeStyle = '#2c3542';
    g.lineWidth = 12;
    g.beginPath();
    g.roundRect(6, 6, FACE_W - 12, FACE_H - 12, 78);
    g.stroke();
    g.strokeStyle = accent;
    g.fillStyle = accent;
    g.lineJoin = 'round';
    g.shadowColor = accent;
    g.shadowBlur = 26;
    eye(162, 1, face, open);
    eye(350, -1, face, open);
    const {upper, lower} = mouthShape(face.smile, Math.max(face.jaw * 0.6, amp));
    g.beginPath();
    [...upper, ...[...lower].reverse()].forEach(([x, y]) => g.lineTo(256 + x * 150, 236 - y * 130));
    g.closePath();
    g.fill();
    g.lineWidth = 6;
    g.stroke();
    g.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  return {tex, paint};
};

const makeLabel = (text: string, accent: string) => {
  const [canvas, g] = makeCanvas(256, 128);
  g.fillStyle = accent;
  g.font = `800 60px ${FONT}`;
  g.textAlign = 'center';
  g.fillText(text.slice(0, 6).toUpperCase(), 128, 86);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};

const ROBOT_BODY: Blob = {a: 0.074, b: 0.064, c: 0.056, n: 4};
const SHELL = '#eef0f4';

const Robot = ({c, pose, frame, seed}: BodyProps) => {
  const face = useMemo(() => makeRobotFace(c.color), [c.color]);
  const label = useMemo(() => makeLabel(c.name, c.color), [c.name, c.color]);
  face.paint(pose.face, blink(frame, seed) * pose.face.eyeOpen, pose.amp);
  const wave = pose.gesture;
  return (
    <group scale={squashScale(pose.stretch)}>
      {[-0.036, 0.036].map((x) => (
        <group key={x}>
          <Limb a={[x, 0.02, 0]} b={[x, 0.065, 0]} r={0.013} color="#343a44" />
          <Ball p={[x, 0.014, 0.01]} r={[0.023, 0.014, 0.033]} color={SHELL} coat={0.6} rough={0.35} />
        </group>
      ))}
      <BlobMesh p={[0, 0.12, 0]} blob={ROBOT_BODY} color={SHELL} rough={0.35} coat={0.6} />
      <mesh position={[0, 0.118, 0.0572]}>
        <planeGeometry args={[0.1, 0.05]} />
        <meshStandardMaterial map={label} roughness={0.5} transparent />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Limb a={[side * 0.072, 0.145, 0]} b={[side * (0.104 + wave * 0.012), 0.1 + wave * 0.055, 0.02 + wave * 0.02]} r={0.0105} color="#343a44" />
          <Ball p={[side * (0.107 + wave * 0.013), 0.09 + wave * 0.068, 0.024 + wave * 0.024]} r={0.0165} color={SHELL} coat={0.6} rough={0.35} />
        </group>
      ))}
      <Cyl p={[0, 0.188, 0]} r={0.02} h={0.03} color="#343a44" />
      <group position={[0, 0.265, 0]} rotation={[pose.pitch, 0, 0]}>
        <Box p={[0, 0, 0]} s={[0.206, 0.152, 0.126]} round={0.044} color={SHELL} rough={0.35} coat={0.6} />
        <mesh position={[0, 0, 0.0636]}>
          <planeGeometry args={[0.176, 0.117]} />
          <meshBasicMaterial map={face.tex} color={SCREEN_GAIN} transparent toneMapped={false} />
        </mesh>
        {[-1, 1].map((side) => (
          <Cyl key={side} p={[side * 0.107, 0, 0]} r={0.027} h={0.022} round={0.008} color={c.color} rough={0.35} coat={0.6} rot={[0, 0, Math.PI / 2]} />
        ))}
        <Limb a={[0.05, 0.07, 0]} b={[0.054, 0.114, 0]} r={0.0042} color="#5a616c" />
        <mesh position={[0.054, 0.122, 0]} scale={0.0135}>
          <sphereGeometry args={[1, 24, 18]} />
          <meshBasicMaterial color={c.color} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
};

// ---------- Человек ----------
const SKIN = '#f6b189';
const HAIR = '#6b3218';
const SHIRT = '#3b4254';
const SHIRT_DARK = '#2d3342';
const JEANS = '#3f5f8f';
const CHAIR = '#a56f48';

const HEAD: Blob = {a: 0.116, b: 0.13, c: 0.112, n: 2.5};
const HAIR_CAP = {blob: HEAD, up: 1, tilt: 0.52, angle: 1.3, thick: 0.11} as const;
const BEARD = {blob: HEAD, up: -1, tilt: 0.62, angle: 1.47, thick: 0.05} as const;
// Чуб: крупные мягкие пряди, зачёсанные набок [x, y, z, rx, ry, rz, наклон]
const LOCKS: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [-0.045, 0.122, 0.055, 0.058, 0.036, 0.05, 0.45],
  [0.02, 0.135, 0.06, 0.064, 0.04, 0.05, 0.15],
  [0.072, 0.112, 0.045, 0.046, 0.034, 0.046, -0.5],
  [-0.02, 0.146, 0.0, 0.07, 0.038, 0.06, 0.2],
  [0.05, 0.138, -0.015, 0.058, 0.036, 0.058, -0.25],
  [0, 0.125, -0.06, 0.075, 0.038, 0.05, 0],
];

// Силуэт худи: низ, талия, плечи, ворот
const TORSO = [[0, -0.2], [0.11, -0.2], [0.148, -0.17], [0.152, -0.04], [0.16, 0.08], [0.15, 0.16], [0.1, 0.215], [0.055, 0.24], [0, 0.245]] as const;

// Ноги и стул: видны только на общем плане. Пол на 0.8 ниже столешницы
const SeatedLegs = () => (
  <group>
    {[-0.078, 0.078].map((x) => (
      <group key={x}>
        <Limb a={[x, -0.22, 0.02]} b={[x, -0.235, 0.31]} r={0.057} color={JEANS} rough={0.85} />
        <Limb a={[x, -0.235, 0.31]} b={[x, -0.68, 0.34]} r={0.05} color={JEANS} rough={0.85} />
        <Ball p={[x, -0.752, 0.38]} r={[0.052, 0.046, 0.098]} color="#f6f4ef" />
        <Box p={[x, -0.785, 0.38]} s={[0.104, 0.028, 0.2]} round={0.013} color="#d9534a" />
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

type ArmProps = {side: 1 | -1; lift: number};

// Рука: плечо и локоть на месте, кисть лежит на столе и поднимается, когда человек говорит
const Arm = ({side, lift}: ArmProps) => {
  const elbow: V3 = [side * (0.215 + lift * 0.01), 0.04 + lift * 0.015, 0.11];
  const wrist: V3 = [side * (0.135 + lift * 0.05), 0.045 + lift * 0.13, 0.27 - lift * 0.02];
  const hand: V3 = [side * (0.12 + lift * 0.055), 0.04 + lift * 0.165, 0.315 - lift * 0.01];
  return (
    <group>
      <Limb a={[side * 0.145, 0.15, 0.0]} b={elbow} r={0.043} color={SHIRT} rough={0.85} />
      <Limb a={elbow} b={wrist} r={0.037} color={SHIRT} rough={0.85} />
      <Ball p={wrist} r={0.039} color={SHIRT_DARK} rough={0.85} />
      <Ball p={hand} r={[0.03, 0.025, 0.038]} color={SKIN} />
      <Ball p={[hand[0] - side * 0.025, hand[1] + 0.008, hand[2] - 0.004]} r={[0.012, 0.011, 0.018]} color={SKIN} />
    </group>
  );
};

const Head = ({face, amp, open}: {face: Face; amp: number; open: number}) => (
  <group>
    <BlobMesh p={[0, 0, 0]} blob={HEAD} color={SKIN} rough={0.6} coat={0.12} />
    <mesh geometry={capGeometry(BEARD)} castShadow>
      <Skin color={shade(HAIR, 0.85)} rough={0.85} />
    </mesh>
    <mesh geometry={capGeometry(HAIR_CAP)} castShadow>
      <Skin color={HAIR} rough={0.7} />
    </mesh>
    {LOCKS.map(([x, y, z, rx, ry, rz, lean]) => (
      <Ball key={`${x}/${z}`} p={[x, y, z]} r={[rx, ry, rz]} rot={[0.25, 0, lean]} color={HAIR} rough={0.7} />
    ))}
    {[-1, 1].map((side) => (
      <Ball key={side} p={[side * 0.117, 0.0, 0.0]} r={[0.018, 0.029, 0.022]} color={shade(SKIN, 0.95)} />
    ))}
    <Eyes blob={HEAD} y={0.012} dx={0.043} r={0.0175} tall={1.35} open={open} face={face} />
    <Brows blob={HEAD} face={face} y={0.053} dx={0.044} w={0.042} color={shade(HAIR, 0.75)} />
    <Ball p={[0, -0.02, frontZ(HEAD, 0, -0.02) + 0.004]} r={[0.0135, 0.012, 0.0135]} color={shade(SKIN, 0.95)} />
    <Blush blob={HEAD} y={-0.026} dx={0.066} r={0.024} face={face} color="#ff7d6b" />
    <Mouth blob={HEAD} y={-0.054} w={0.052} lift={0.0045} face={face} amp={amp} color="#5a1f1f" />
  </group>
);

const Human = ({c, pose, frame, seed}: BodyProps) => {
  const open = blink(frame, seed) * pose.face.eyeOpen;
  const headYaw = Math.max(-0.5, Math.min(0.5, pose.yaw - c.baseYaw));
  const breathe = 1 + (pose.stretch - 1) * 0.5;
  return (
    <group>
      <SeatedLegs />
      <group scale={[1, breathe, 1]}>
        <mesh geometry={spun('torso', TORSO)} scale={[1, 1, 0.78]} castShadow receiveShadow>
          <Skin color={SHIRT} rough={0.85} />
        </mesh>
        {/* капюшон складкой вокруг шеи и шнурки */}
        <mesh position={[0, 0.222, -0.012]} rotation={[Math.PI / 2 - 0.22, 0, 0]} scale={[1.1, 1, 1]} castShadow>
          <torusGeometry args={[0.07, 0.029, 24, 48]} />
          <Skin color={SHIRT_DARK} rough={0.85} />
        </mesh>
        {[-0.026, 0.026].map((x) => (
          <Limb key={x} a={[x, 0.17, 0.114]} b={[x * 1.1, 0.085, 0.129]} r={0.005} color="#e8e6df" />
        ))}
        <Arm side={1} lift={pose.gesture} />
        <Arm side={-1} lift={pose.gesture * 0.3} />
        <Cyl p={[0, 0.275, 0]} r={0.044} r2={0.05} h={0.1} color={shade(SKIN, 0.9)} />
      </group>
      <group position={[0, 0.42 + pose.y * 0.25, 0]} rotation={[pose.pitch, headYaw, pose.roll]} scale={squashScale(1 + (pose.stretch - 1) * 0.35)}>
        <Head face={pose.face} amp={pose.amp} open={open} />
      </group>
    </group>
  );
};

const BODIES = {cube: Cube, robot: Robot, human: Human};

// Мягкая тень под маскотом: сажает его на стол
const ContactShadow = ({lift}: {lift: number}) => {
  const tex = useMemo(glowTexture, []);
  return (
    <mesh position={[0, 0.0015, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={1 + lift * 3}>
      <planeGeometry args={[0.36, 0.3]} />
      <meshBasicMaterial map={tex} color="#000000" transparent opacity={Math.max(0.1, 0.5 - lift * 4)} depthWrite={false} />
    </mesh>
  );
};

export const Characters = ({placed, beats, frame}: {placed: Placed[]; beats: Beat[]; frame: number}) => (
  <group>
    {placed.map((c, i) => {
      const seed = i * 17 + 3;
      const pose = poseOf(c, beats, placed, frame, seed);
      const Body = BODIES[c.kind];
      // человек сидит на месте и поворачивает только голову; маскоты поворачиваются целиком
      const isHuman = c.kind === 'human';
      return (
        <group key={c.id} position={[c.pos[0], c.pos[1], c.pos[2]]}>
          {!isHuman && <ContactShadow lift={pose.y} />}
          <group position={[0, isHuman ? 0 : pose.y, 0]} rotation={[0, isHuman ? c.baseYaw : pose.yaw, isHuman ? 0 : pose.roll]}>
            <Body c={c} pose={pose} frame={frame} seed={seed} />
          </group>
        </group>
      );
    })}
  </group>
);
