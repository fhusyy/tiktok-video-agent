/* eslint-disable ts-patterns/no-magic-numbers -- модели персонажей: размеры, координаты частей и цвета — данные моделей */
import {useMemo} from 'react';
import * as THREE from 'three';
import {FONT} from '../fonts';
import {blink, type Placed} from '../layout';
import type {Beat} from '../types';
import {poseOf, type Face, type Pose} from './animation';
import {Blush, Brows, Eyes, Mouth, mouthShape} from './faces';
import {Ball, BlobMesh, Box, Cyl, Limb, OutlineContext, type Blob, type V3} from './soft';
import {glowTexture, makeCanvas} from './textures';
import {Hero} from './Hero';

const shade = (hex: string, k: number) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

// Сжатие и вытягивание с сохранением объёма
const squashScale = (stretch: number): V3 => [1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch)];

type BodyProps = {c: Placed; pose: Pose; frame: number; seed: number; beats: readonly Beat[]};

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

const BODIES = {cube: Cube, robot: Robot, human: Hero};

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
  <OutlineContext.Provider value>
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
            <Body c={c} pose={pose} frame={frame} seed={seed} beats={beats} />
          </group>
        </group>
      );
    })}
  </group>
  </OutlineContext.Provider>
);
