/* eslint-disable ts-patterns/no-magic-numbers -- общие детали декораций: размеры и цвета предметов — это данные сцены */
import {useMemo, type ReactNode} from 'react';
import * as THREE from 'three';
import {Ball, Box, Cyl, Limb, spun, type V3} from '../soft';
import {skylineTexture, type SkylineTheme} from '../textures';

export {Ball, Box, Cyl};
export type {V3};

// Профиль кружки: дно, стенка, скруглённая кромка и внутренняя сторона
const MUG = [[0, 0], [0.032, 0.001], [0.042, 0.012], [0.045, 0.06], [0.046, 0.108], [0.0445, 0.1125], [0.042, 0.108], [0.041, 0.06], [0.034, 0.018], [0, 0.014]] as const;

// Комната-коробка: пол на y = FLOOR_Y, верх стола на y = 0 (см. layout.ts)
export const FLOOR_Y = -0.8;
export const ROOM = {left: -3, right: 3, back: -2.2, front: 3, top: 2.1} as const;

export const Desk = ({color, legs}: {color: string; legs: string}) => (
  <group>
    <Box p={[0, -0.03, 0.15]} s={[2.6, 0.06, 1.2]} round={0.026} color={color} rough={0.5} />
    {[[-1.15, -0.35], [1.15, -0.35], [-1.15, 0.65], [1.15, 0.65]].map(([x, z]) => (
      <Limb key={`${x}${z}`} a={[x, -0.08, z]} b={[x * 1.04, -0.78, z * 1.04]} r={0.034} color={legs} />
    ))}
  </group>
);

const COFFEE = '#4a2c1c';

export const Mug = ({p, color}: {p: V3; color: string}) => (
  <group position={p}>
    <mesh geometry={spun('mug', MUG)} castShadow receiveShadow>
      <meshPhysicalMaterial color={color} roughness={0.35} clearcoat={0.5} clearcoatRoughness={0.2} side={THREE.DoubleSide} />
    </mesh>
    <mesh position={[0, 0.093, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.04, 40]} />
      <meshStandardMaterial color={COFFEE} roughness={0.15} />
    </mesh>
    <mesh position={[0.048, 0.058, 0]} scale={[0.8, 1, 1]} castShadow>
      <torusGeometry args={[0.027, 0.0075, 20, 40]} />
      <meshPhysicalMaterial color={color} roughness={0.35} clearcoat={0.5} />
    </mesh>
  </group>
);

const LEAVES = 13;

export const Plant = ({p, pot, size = 1}: {p: V3; pot: string; size?: number}) => (
  <group position={p} scale={size}>
    <Cyl p={[0, 0.15, 0]} r={0.17} r2={0.125} h={0.3} round={0.03} color={pot} rough={0.6} />
    <Cyl p={[0, 0.285, 0]} r={0.15} h={0.04} color="#4b3527" rough={1} />
    {Array.from({length: LEAVES}, (_, i) => {
      const a = i * 2.4;
      const lean = 0.12 + (i / LEAVES) * 0.75;
      const long = 0.36 - (i % 3) * 0.04;
      // лист растёт из середины горшка и отклоняется наружу
      const tip: V3 = [Math.sin(a) * Math.sin(lean), Math.cos(lean), Math.cos(a) * Math.sin(lean)];
      return (
        <group key={i} position={[0, 0.27, 0]} rotation={[0, a, 0]}>
          <Ball
            p={[0, tip[1] * long, Math.sin(lean) * long]}
            r={[0.072, long, 0.014]}
            rot={[lean, 0, 0]}
            color={['#3f9a63', '#2f7f50', '#57b074'][i % 3]}
            rough={0.55}
          />
        </group>
      );
    })}
  </group>
);

export const Clock = ({p, rot}: {p: V3; rot?: V3}) => (
  <group position={p} rotation={rot}>
    <Cyl p={[0, 0, 0]} r={0.2} h={0.05} round={0.02} color="#2c3138" seg={56} rot={[Math.PI / 2, 0, 0]} />
    <Cyl p={[0, 0, 0.018]} r={0.172} h={0.03} round={0.005} color="#f7f4ec" seg={56} rot={[Math.PI / 2, 0, 0]} />
    <Limb a={[0, 0, 0.037]} b={[0, 0.11, 0.037]} r={0.006} color="#22262c" />
    <Limb a={[0, 0, 0.037]} b={[0.075, 0.02, 0.037]} r={0.007} color="#22262c" />
    <Ball p={[0, 0, 0.04]} r={0.013} color="#e0604c" />
  </group>
);

type ShellProps = {back: string; side: string; front: string; floor: ReactNode; ceiling: string};

// Четыре стены, пол и потолок. Стены односторонние: камера всегда внутри
export const Shell = ({back, side, front, floor, ceiling}: ShellProps) => {
  const w = ROOM.right - ROOM.left;
  const d = ROOM.front - ROOM.back;
  const h = ROOM.top - FLOOR_Y;
  const midY = (ROOM.top + FLOOR_Y) / 2;
  const midZ = (ROOM.front + ROOM.back) / 2;
  const walls: {p: V3; ry: number; size: number; color: string}[] = [
    {p: [0, midY, ROOM.back], ry: 0, size: w, color: back},
    {p: [0, midY, ROOM.front], ry: Math.PI, size: w, color: front},
    {p: [ROOM.left, midY, midZ], ry: Math.PI / 2, size: d, color: side},
    {p: [ROOM.right, midY, midZ], ry: -Math.PI / 2, size: d, color: side},
  ];
  return (
    <group>
      {walls.map((wall) => (
        <mesh key={wall.ry} position={wall.p} rotation={[0, wall.ry, 0]} receiveShadow>
          <planeGeometry args={[wall.size, h]} />
          <meshStandardMaterial color={wall.color} roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, FLOOR_Y, midZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        {floor}
      </mesh>
      <mesh position={[0, ROOM.top, midZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={ceiling} roughness={1} />
      </mesh>
    </group>
  );
};

type WindowProps = {p: V3; w: number; h: number; theme: SkylineTheme; frame: string; panes: number};

// Окно на задней стене: вид на город, рама и вертикальные импосты
export const Window = ({p, w, h, theme, frame, panes}: WindowProps) => {
  const tex = useMemo(() => skylineTexture(11, theme), [theme]);
  const bar = 0.06;
  return (
    <group position={p}>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {Array.from({length: panes + 1}, (_, i) => (
        <Box key={i} p={[-w / 2 + (w / panes) * i, 0, 0.02]} s={[bar, h + bar, 0.06]} color={frame} />
      ))}
      <Box p={[0, h / 2, 0.02]} s={[w, bar, 0.06]} color={frame} />
      <Box p={[0, -h / 2, 0.06]} s={[w + 0.15, bar, 0.16]} color={frame} />
    </group>
  );
};

type SunProps = {p: V3; color: string; intensity: number};

// Главный направленный свет с тенями: область теней охватывает стол и персонажей
export const Sun = ({p, color, intensity}: SunProps) => (
  <directionalLight
    position={p}
    color={color}
    intensity={intensity}
    castShadow
    shadow-mapSize-width={2048}
    shadow-mapSize-height={2048}
    shadow-radius={5}
    shadow-bias={-0.0006}
    shadow-normalBias={0.02}
    shadow-camera-left={-2.4}
    shadow-camera-right={2.4}
    shadow-camera-top={2.4}
    shadow-camera-bottom={-2.4}
    shadow-camera-near={0.1}
    shadow-camera-far={14}
  />
);
