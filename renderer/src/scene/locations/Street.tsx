/* eslint-disable ts-patterns/no-magic-numbers -- декорация улицы: координаты, размеры и цвета предметов — это данные сцены */
import {useMemo} from 'react';
import * as THREE from 'three';
import {facadeTexture, glowTexture, signTexture, skyTexture, tilesTexture} from '../textures';
import {Ball, Box, Cyl, Desk, FLOOR_Y, Mug, Plant, Sun, type V3} from './shared';

const SKY_STOPS = [[0, '#5aa7e8'], [0.45, '#a9d6f2'], [0.7, '#ffdcae'], [1, '#ffb27a']] as const;
const WALLS = ['#e58b6b', '#f0c27b', '#8fb7c9', '#d9857f', '#b9a3d0', '#f3d9a4'];

// Дома вдоль дороги напротив кафе
const HOUSES = [
  {x: -5.6, w: 1.9, h: 3.4}, {x: -3.6, w: 1.8, h: 2.7}, {x: -1.7, w: 1.8, h: 3.7},
  {x: 0.2, w: 1.8, h: 2.9}, {x: 2.2, w: 2, h: 3.9}, {x: 4.3, w: 1.9, h: 2.8}, {x: 6.2, w: 1.8, h: 3.5},
];

const House = ({p, w, h, i}: {p: V3; w: number; h: number; i: number}) => {
  const wall = WALLS[i % WALLS.length];
  const tex = useMemo(() => facadeTexture(wall, i * 13), [wall, i]);
  return (
    <group position={p}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, 1.4]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      <Box p={[0, h + 0.05, 0]} s={[w + 0.12, 0.1, 1.5]} color="#7a5348" />
    </group>
  );
};

const Tree = ({p, size = 1}: {p: V3; size?: number}) => (
  <group position={p} scale={size}>
    <Cyl p={[0, 0.5, 0]} r={0.06} r2={0.09} h={1} color="#7a5238" />
    <Ball p={[0, 1.25, 0]} r={0.45} color="#5fa657" />
    <Ball p={[0.28, 1.05, 0.1]} r={0.3} color="#4f9350" />
    <Ball p={[-0.26, 1.08, -0.05]} r={0.32} color="#6fb861" />
  </group>
);

const Car = ({p, color}: {p: V3; color: string}) => (
  <group position={p}>
    <Box p={[0, 0.26, 0]} s={[1.5, 0.26, 0.62]} color={color} rough={0.35} />
    <Box p={[-0.05, 0.5, 0]} s={[0.8, 0.26, 0.56]} color={color} rough={0.35} />
    <Box p={[-0.05, 0.5, 0.285]} s={[0.68, 0.18, 0.01]} color="#bfe0f2" rough={0.2} />
    <Box p={[0.75, 0.28, 0.2]} s={[0.02, 0.08, 0.12]} color="#fff2c4" glow={0.8} />
    {[-0.48, 0.48].map((x) => (
      <Cyl key={x} p={[x, 0.14, 0.3]} r={0.14} h={0.08} color="#23262b" rot={[Math.PI / 2, 0, 0]} />
    ))}
  </group>
);

const LampPost = ({p}: {p: V3}) => (
  <group position={p}>
    <Cyl p={[0, 1.1, 0]} r={0.035} r2={0.05} h={2.2} color="#2f3a40" />
    <Ball p={[0, 2.28, 0]} r={0.14} color="#fff0c8" />
  </group>
);

// Фасад кафе за спиной человека: витрина, полосатый навес, вывеска
const Cafe = () => {
  const sign = useMemo(() => signTexture('КАФЕ', '#2f4f46', '#ffe9b8'), []);
  return (
    <group position={[0, 0, 3]} rotation={[0, Math.PI, 0]}>
      <Box p={[0, 0.9, -0.1]} s={[7, 3.4, 0.2]} color="#f3dcc0" />
      {[-1.15, 1.15].map((x) => (
        <group key={x} position={[x, 0.2, 0.02]}>
          <Box p={[0, 0, 0]} s={[1.5, 1.3, 0.04]} color="#5b3d2b" />
          <Box p={[0, 0, 0.02]} s={[1.36, 1.16, 0.03]} color="#ffd48a" glow={0.35} />
          <Box p={[0, 0, 0.04]} s={[0.04, 1.16, 0.03]} color="#5b3d2b" />
        </group>
      ))}
      <Box p={[0, -0.05, 0.02]} s={[0.66, 1.5, 0.05]} color="#2f6f62" />
      {Array.from({length: 14}, (_, i) => (
        <Box
          key={i}
          p={[-2.1 + i * 0.323, 1.1, 0.3]}
          s={[0.323, 0.03, 0.75]}
          color={i % 2 ? '#fdf6ea' : '#d9534a'}
          rot={[0.5, 0, 0]}
        />
      ))}
      <mesh position={[0, 1.65, 0.02]}>
        <planeGeometry args={[1.8, 0.45]} />
        <meshStandardMaterial map={sign} roughness={0.8} />
      </mesh>
    </group>
  );
};

// Гирлянда от фасада кафе через улицу
const Garland = () => {
  const glow = useMemo(glowTexture, []);
  return (
    <group>
      {Array.from({length: 13}, (_, i) => {
        const t = i / 12;
        const y = 1.65 - Math.sin(t * Math.PI) * 0.35;
        return (
          <group key={i} position={[-3.2 + t * 6.4, y, -1.1]}>
            <mesh>
              <sphereGeometry args={[0.035, 20, 14]} />
              <meshBasicMaterial color="#fff0b8" toneMapped={false} />
            </mesh>
            <sprite scale={[0.3, 0.3, 0.3]}>
              <spriteMaterial map={glow} color="#ffcf7a" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
            </sprite>
          </group>
        );
      })}
    </group>
  );
};

export const Street = () => {
  const sky = useMemo(() => skyTexture(SKY_STOPS), []);
  const paving = useMemo(() => tilesTexture('#d8c4ab', '#cdb79c', '#b7a188', [16, 8]), []);
  return (
    <group>
      <hemisphereLight args={['#d5ecff', '#c99a72', 1.35]} />
      <Sun p={[2.2, 2.6, 2]} color="#ffd9a6" intensity={2.1} />
      <directionalLight position={[-2, 1.3, -2.4]} intensity={0.9} color="#ffb98a" />
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[14, 14, 12, 40, 1, true]} />
        <meshBasicMaterial map={sky} side={THREE.BackSide} toneMapped={false} />
      </mesh>

      {/* тротуар, бордюр, дорога */}
      <mesh position={[0, FLOOR_Y, 1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 5.2]} />
        <meshStandardMaterial map={paving} roughness={0.95} />
      </mesh>
      <Box p={[0, FLOOR_Y - 0.02, -1.6]} s={[28, 0.1, 0.12]} color="#e9e2d6" />
      <mesh position={[0, FLOOR_Y - 0.06, -7.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 12]} />
        <meshStandardMaterial color="#5d6370" roughness={1} />
      </mesh>
      {Array.from({length: 9}, (_, i) => (
        <Box key={i} p={[-6 + i * 1.5, FLOOR_Y - 0.055, -3]} s={[0.7, 0.01, 0.08]} color="#f4efe2" />
      ))}

      {HOUSES.map((h, i) => (
        <House key={h.x} p={[h.x, FLOOR_Y, -6]} w={h.w} h={h.h} i={i} />
      ))}
      {/* дома сбоку закрывают горизонт на общем плане */}
      {[-1.5, 1.2].map((z, i) => (
        <group key={z} rotation={[0, Math.PI / 2, 0]}>
          <House p={[-z, FLOOR_Y, -7]} w={2.5} h={3.2 + i * 0.6} i={i + 2} />
          <House p={[-z, FLOOR_Y, 7]} w={2.5} h={3.6 - i * 0.6} i={i + 4} />
        </group>
      ))}
      <Tree p={[-2.2, FLOOR_Y, -1.9]} size={1.1} />
      <Tree p={[2.1, FLOOR_Y, -2]} size={1.25} />
      <Tree p={[-4.3, FLOOR_Y, 0.6]} />
      <LampPost p={[-0.95, FLOOR_Y, -1.85]} />
      <Car p={[0.5, FLOOR_Y, -2.5]} color="#4f8bd6" />
      <Car p={[-3.3, FLOOR_Y, -3.7]} color="#f2b53c" />
      <Cafe />
      <Garland />
      <Plant p={[1.9, FLOOR_Y, 2.5]} pot="#c96f4a" size={1.2} />
      <Plant p={[-1.95, FLOOR_Y, 2.5]} pot="#c96f4a" size={1.2} />

      <Desk color="#a8683f" legs="#33403f" />
      <Mug p={[0.82, 0, -0.2]} color="#fdf6ea" />
      <Cyl p={[-0.88, 0.06, -0.22]} r={0.04} r2={0.05} h={0.12} color="#8fd0c4" />
      {['#ff6b6b', '#ffd166', '#ff9ecd'].map((color, i) => (
        <group key={color}>
          <Cyl p={[-0.9 + i * 0.02, 0.17, -0.22]} r={0.005} h={0.14} color="#4f9350" rot={[0, 0, 0.25 - i * 0.25]} />
          <Ball p={[-0.925 + i * 0.045, 0.25, -0.22]} r={0.03} color={color} />
        </group>
      ))}
    </group>
  );
};
