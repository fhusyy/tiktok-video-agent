/* eslint-disable ts-patterns/no-magic-numbers -- декорация кухни: координаты, размеры и цвета предметов — это данные сцены */
import {useMemo} from 'react';
import * as THREE from 'three';
import {SKYLINES, tilesTexture} from '../textures';
import {Ball, Box, Clock, Cyl, Desk, Mug, Plant, ROOM, Shell, Sun, Window, type V3} from './shared';

const FRONT_COLOR = '#3f8f86';
const JARS = ['#e0604c', '#f0b03f', '#7fb069', '#c98bb9', '#e8935a'];

const Cabinet = ({p, w, h, d}: {p: V3; w: number; h: number; d: number}) => (
  <group position={p}>
    <Box p={[0, 0, 0]} s={[w - 0.02, h, d]} color={FRONT_COLOR} />
    <Box p={[0, 0, d / 2 + 0.005]} s={[w - 0.12, h - 0.12, 0.012]} color="#4ba197" />
    <Box p={[w / 2 - 0.12, 0, d / 2 + 0.025]} s={[0.02, 0.14, 0.02]} color="#f2d9a0" />
  </group>
);

const Stove = ({p}: {p: V3}) => (
  <group position={p}>
    <Box p={[0, 0, 0]} s={[0.68, 0.72, 0.5]} color="#eceae4" />
    <Box p={[0, -0.05, 0.255]} s={[0.5, 0.36, 0.015]} color="#22262b" />
    <Box p={[0, 0.2, 0.28]} s={[0.5, 0.025, 0.025]} color="#b9bec4" />
    <Cyl p={[0.05, 0.47, 0]} r={0.17} r2={0.15} h={0.2} color="#d9534a" />
    <Cyl p={[0.05, 0.58, 0]} r={0.18} h={0.025} color="#b8413a" />
    <Ball p={[0.05, 0.61, 0]} r={0.03} color="#2b2b2b" />
  </group>
);

const Fridge = ({p}: {p: V3}) => (
  <group position={p}>
    <Box p={[0, 0, 0]} s={[0.85, 1.9, 0.6]} color="#f6e7c8" rough={0.35} />
    <Box p={[0, 0.3, -0.305]} s={[0.85, 0.02, 0.01]} color="#c7b48e" />
    <Box p={[-0.33, 0.55, -0.33]} s={[0.03, 0.35, 0.03]} color="#b9bec4" />
    <Box p={[-0.33, 0.05, -0.33]} s={[0.03, 0.35, 0.03]} color="#b9bec4" />
    {JARS.slice(0, 4).map((color, i) => (
      <Box key={color} p={[-0.1 + (i % 2) * 0.25, 0.7 - i * 0.12, -0.31]} s={[0.12, 0.1, 0.01]} color={color} rot={[0, 0, (i - 1.5) * 0.12]} />
    ))}
  </group>
);

const JarShelf = ({p}: {p: V3}) => (
  <group position={p}>
    {[0, 0.5].map((y, row) => (
      <group key={y} position={[0, y, 0]}>
        <Box p={[0, 0, 0]} s={[1.2, 0.04, 0.24]} color="#9c6b43" />
        {JARS.map((color, i) => (
          <group key={color} position={[-0.46 + i * 0.23, 0, 0]}>
            <Cyl p={[0, 0.12, 0]} r={0.075} h={0.2} color={JARS[(i + row * 2) % JARS.length]} />
            <Cyl p={[0, 0.235, 0]} r={0.06} h={0.03} color="#f3ead8" />
          </group>
        ))}
      </group>
    ))}
  </group>
);

// Абажур над столом — главный тёплый свет сцены
const Pendant = () => (
  <group position={[0, 1.35, 0.1]}>
    <Cyl p={[0, 0.45, 0]} r={0.008} h={0.75} color="#3a2c22" />
    <mesh castShadow>
      <cylinderGeometry args={[0.07, 0.3, 0.24, 56, 1, true]} />
      <meshStandardMaterial color="#e8734a" side={THREE.DoubleSide} emissive="#e8734a" emissiveIntensity={0.25} />
    </mesh>
    <mesh position={[0, -0.08, 0]}>
      <sphereGeometry args={[0.07, 32, 24]} />
      <meshBasicMaterial color="#fff0c8" toneMapped={false} />
    </mesh>
    <pointLight position={[0, -0.2, 0.15]} color="#ffc27a" intensity={2.6} distance={4.5} decay={1.5} />
  </group>
);

const FruitBowl = ({p}: {p: V3}) => (
  <group position={p}>
    <Cyl p={[0, 0.035, 0]} r={0.14} r2={0.07} h={0.07} color="#5b8fc9" />
    <Ball p={[-0.05, 0.09, 0.02]} r={0.05} color="#d9382f" />
    <Ball p={[0.05, 0.09, 0.03]} r={0.048} color="#f29b30" />
    <Ball p={[0, 0.1, -0.05]} r={0.05} color="#86b83c" />
  </group>
);

export const Kitchen = () => {
  const floor = useMemo(() => tilesTexture('#f1e3c6', '#c96f4a', '#d8c6a4', [5, 4.5]), []);
  const splash = useMemo(() => tilesTexture('#fdf8ee', '#f4ead6', '#d9ccb2', [14, 1.6]), []);
  return (
    <group>
      <color attach="background" args={['#f0d9b5']} />
      <hemisphereLight args={['#fff0dc', '#b5805a', 1.25]} />
      <Sun p={[0.9, 2.5, 2.4]} color="#ffe0b8" intensity={1.5} />
      <directionalLight position={[-1.4, 1.2, -2]} intensity={0.7} color="#ffb28a" />
      <Shell back="#f5dfba" side="#f0d4a6" front="#e9b98a" ceiling="#fff6e6" floor={<meshStandardMaterial map={floor} roughness={0.7} />} />

      {/* рабочая стена */}
      <mesh position={[0, 0.3, ROOM.back + 0.01]}>
        <planeGeometry args={[6, 0.66]} />
        <meshStandardMaterial map={splash} roughness={0.4} />
      </mesh>
      {[-2.6, -1.9, 0.5, 1.2, 1.9, 2.6].map((x) => (
        <Cabinet key={x} p={[x, -0.43, ROOM.back + 0.28]} w={0.7} h={0.72} d={0.5} />
      ))}
      <Cabinet p={[-0.2, -0.43, ROOM.back + 0.28]} w={0.7} h={0.72} d={0.5} />
      <Stove p={[-1.05, -0.43, ROOM.back + 0.28]} />
      <Box p={[0.95, -0.04, ROOM.back + 0.28]} s={[4, 0.06, 0.56]} color="#8a5a3a" />
      <Box p={[-2.25, -0.04, ROOM.back + 0.28]} s={[1.5, 0.06, 0.56]} color="#8a5a3a" />
      <Window p={[0.35, 1.05, ROOM.back + 0.03]} w={1.5} h={0.95} theme={SKYLINES.dusk} frame="#fffaf0" panes={2} />
      {[-2.5, -1.8, 1.6, 2.3].map((x) => (
        <Cabinet key={x} p={[x, 1.2, ROOM.back + 0.18]} w={0.7} h={0.8} d={0.3} />
      ))}
      <Box p={[-1.05, 1.25, ROOM.back + 0.22]} s={[0.6, 0.3, 0.4]} color="#d5d9dc" />
      <Plant p={[0.35, -0.01, ROOM.back + 0.25]} pot="#f3ead8" size={0.5} />
      {JARS.slice(0, 3).map((color, i) => (
        <Cyl key={color} p={[1.2 + i * 0.2, 0.09, ROOM.back + 0.22]} r={0.07} h={0.2} color={color} />
      ))}

      {/* за спиной человека */}
      <Fridge p={[1.05, 0.15, ROOM.front - 0.32]} />
      <JarShelf p={[-0.95, 0.55, ROOM.front - 0.14]} />
      <Clock p={[0.15, 1.35, ROOM.front - 0.05]} rot={[0, Math.PI, 0]} />

      <Pendant />
      <Desk color="#b87a4b" legs="#7d4e2e" />
      <FruitBowl p={[0.88, 0, -0.18]} />
      <Mug p={[-0.85, 0, -0.2]} color="#f3ead8" />
    </group>
  );
};
