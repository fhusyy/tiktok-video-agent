/* eslint-disable ts-patterns/no-magic-numbers -- декорация комнаты: координаты, размеры и цвета предметов — это данные сцены */
// Уютная комната вечером: тёплая настольная лампа, холодный свет из окна, полки с книгами за спиной героя,
// мелочи на столе для врезок крупным планом. Стены со всех сторон: крупные планы смотрят и к окну, и от него.
import {useMemo} from 'react';
import * as THREE from 'three';
import {hash} from '../../layout';
import {Limb, Skin} from '../soft';
import {glowTexture, SKYLINES} from '../textures';
import {Ball, Box, Cyl, Desk, Plant, Window, type V3} from './shared';

const R = {left: -2.2, right: 2.6, back: -1.6, front: 2.6, floor: -0.8, top: 1.75} as const;
const WARM = '#ffb066';
const BOOKS = ['#c8553d', '#2f6f8f', '#e0a83c', '#4c8c5a', '#7d5ba6', '#d98c5f', '#3d4f7a', '#b8483b'];
const STICKY = ['#ffd84d', '#ff9fb8', '#8fe0c8', '#9fc2ff'];

type WallProps = {p: V3; ry: number; w: number; color: string};
const Wall = ({p, ry, w, color}: WallProps) => (
  <mesh position={p} rotation={[0, ry, 0]} receiveShadow>
    <planeGeometry args={[w, R.top - R.floor]} />
    <Skin color={color} />
  </mesh>
);

const Room = () => {
  const midY = (R.top + R.floor) / 2;
  const w = R.right - R.left;
  const d = R.front - R.back;
  return (
    <group>
      <Wall p={[(R.left + R.right) / 2, midY, R.back]} ry={0} w={w} color="#ead2b0" />
      <Wall p={[(R.left + R.right) / 2, midY, R.front]} ry={Math.PI} w={w} color="#dcc09c" />
      <Wall p={[R.left, midY, (R.back + R.front) / 2]} ry={Math.PI / 2} w={d} color="#e3c8a4" />
      <Wall p={[R.right, midY, (R.back + R.front) / 2]} ry={-Math.PI / 2} w={d} color="#e3c8a4" />
      <mesh position={[(R.left + R.right) / 2, R.floor, (R.back + R.front) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <Skin color="#8c5d3e" />
      </mesh>
      <mesh position={[0.2, R.floor + 0.004, 1.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.25, 48]} />
        <Skin color="#b5574b" />
      </mesh>
      <mesh position={[(R.left + R.right) / 2, R.top, (R.back + R.front) / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <Skin color="#efe2cc" />
      </mesh>
      {/* плинтус по всем стенам */}
      <Box p={[(R.left + R.right) / 2, R.floor + 0.05, R.back + 0.015]} s={[w, 0.1, 0.03]} color="#f4ead9" />
      <Box p={[(R.left + R.right) / 2, R.floor + 0.05, R.front - 0.015]} s={[w, 0.1, 0.03]} color="#f4ead9" />
    </group>
  );
};

// Книжная полка: книги разной высоты и толщины, кое-где наклонены
const Bookshelf = ({p, ry = 0, rows = 3, width = 1.1}: {p: V3; ry?: number; rows?: number; width?: number}) => (
  <group position={p} rotation={[0, ry, 0]}>
    <Box p={[0, (rows * 0.36) / 2, -0.02]} s={[width + 0.08, rows * 0.36 + 0.06, 0.04]} color="#7a4f33" />
    {Array.from({length: rows + 1}, (_, r) => (
      <Box key={`shelf${r}`} p={[0, r * 0.36, 0.1]} s={[width + 0.08, 0.035, 0.26]} color="#9b6a45" />
    ))}
    {[-1, 1].map((side) => (
      <Box key={side} p={[(side * (width + 0.04)) / 2, (rows * 0.36) / 2, 0.1]} s={[0.04, rows * 0.36 + 0.04, 0.26]} color="#8a5c3c" />
    ))}
    {Array.from({length: rows}, (_, r) => {
      let x = -width / 2 + 0.04;
      return Array.from({length: 14}, (_, i) => {
        const n = r * 31 + i;
        const thick = 0.045 + hash(n) * 0.04;
        const tall = 0.2 + hash(n + 5) * 0.1;
        const lean = hash(n + 9) > 0.86 ? 0.22 : 0;
        const at = x + thick / 2;
        x += thick + 0.006 + (lean ? 0.03 : 0);
        if (x > width / 2 - 0.02 || hash(n + 13) > 0.93) return null;
        return <Box key={n} p={[at, r * 0.36 + 0.02 + tall / 2, 0.11]} s={[thick, tall, 0.19]} rot={[0, 0, lean]} color={BOOKS[n % BOOKS.length]} />;
      });
    })}
  </group>
);

const Poster = ({p, ry = 0, w, h, colors}: {p: V3; ry?: number; w: number; h: number; colors: readonly [string, string, string]}) => (
  <group position={p} rotation={[0, ry, 0]}>
    <Box p={[0, 0, 0]} s={[w + 0.06, h + 0.06, 0.025]} color="#3b2a22" />
    <Box p={[0, 0, 0.012]} s={[w, h, 0.01]} color={colors[0]} />
    <Ball p={[0, h * 0.12, 0.02]} r={[w * 0.28, w * 0.28, 0.005]} color={colors[1]} />
    <Box p={[0, -h * 0.3, 0.02]} s={[w * 0.7, h * 0.08, 0.005]} color={colors[2]} />
  </group>
);

// Гирлянда: тёплые огоньки по провисающей дуге
const FairyLights = ({from, to, sag, count}: {from: V3; to: V3; sag: number; count: number}) => {
  const glow = useMemo(glowTexture, []);
  return (
    <group>
      {Array.from({length: count}, (_, i) => {
        const t = i / (count - 1);
        const x = from[0] + (to[0] - from[0]) * t;
        const z = from[2] + (to[2] - from[2]) * t;
        const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sag;
        return (
          <group key={i} position={[x, y, z]}>
            <mesh>
              <sphereGeometry args={[0.016, 12, 10]} />
              <meshBasicMaterial color="#ffe3a3" toneMapped={false} />
            </mesh>
            <sprite scale={[0.16, 0.16, 0.16]}>
              <spriteMaterial map={glow} color={WARM} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
            </sprite>
          </group>
        );
      })}
    </group>
  );
};

// Настольная лампа на шарнире: главный тёплый свет кадра
const DeskLamp = ({p}: {p: V3}) => {
  const glow = useMemo(glowTexture, []);
  return (
    <group position={p} rotation={[0, 0.5, 0]}>
      <Cyl p={[0, 0.015, 0]} r={0.085} r2={0.095} h={0.03} color="#2f3a46" />
      <Limb a={[0, 0.03, 0]} b={[0.02, 0.36, -0.06]} r={0.011} color="#2f3a46" />
      <Limb a={[0.02, 0.36, -0.06]} b={[0.17, 0.47, 0.02]} r={0.011} color="#2f3a46" />
      <mesh position={[0.2, 0.43, 0.05]} rotation={[0.5, 0, -0.35]} castShadow>
        <cylinderGeometry args={[0.035, 0.1, 0.13, 40, 1, true]} />
        <meshToonMaterial color="#2f3a46" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.21, 0.39, 0.08]}>
        <sphereGeometry args={[0.03, 20, 16]} />
        <meshBasicMaterial color="#fff1c9" toneMapped={false} />
      </mesh>
      <sprite position={[0.21, 0.39, 0.08]} scale={[0.55, 0.55, 0.55]}>
        <spriteMaterial map={glow} color={WARM} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight position={[0.22, 0.36, 0.1]} color={WARM} intensity={4.2} distance={3.4} decay={1.5} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-bias={-0.002} />
    </group>
  );
};

const PencilCup = ({p}: {p: V3}) => (
  <group position={p}>
    <Cyl p={[0, 0.06, 0]} r={0.042} r2={0.038} h={0.12} round={0.006} color="#d9744a" />
    {[['#f2c230', -0.012, 0.01, 0.12], ['#3c7dd9', 0.014, -0.006, -0.1], ['#e0503f', 0.002, 0.016, 0.02], ['#4caf6a', -0.016, -0.012, -0.18]].map(([c, x, z, tilt]) => (
      <Limb key={c as string} a={[x as number, 0.05, z as number]} b={[(x as number) + Math.sin(tilt as number) * 0.16, 0.22, (z as number) + 0.01]} r={0.0065} color={c as string} />
    ))}
  </group>
);

// Стакан воды: прозрачная стенка и чуть голубоватая вода
const Glass = ({p}: {p: V3}) => (
  <group position={p}>
    <mesh position={[0, 0.06, 0]}>
      <cylinderGeometry args={[0.036, 0.03, 0.12, 40, 1, true]} />
      <meshPhysicalMaterial color="#e6f2ff" roughness={0.05} transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
    <mesh position={[0, 0.042, 0]}>
      <cylinderGeometry args={[0.033, 0.03, 0.08, 40]} />
      <meshPhysicalMaterial color="#b9dcf5" roughness={0.05} transparent opacity={0.45} depthWrite={false} />
    </mesh>
  </group>
);

const BookStack = ({p}: {p: V3}) => (
  <group position={p} rotation={[0, 0.25, 0]}>
    {[['#2f6f8f', 0.32, 0.03], ['#e0a83c', 0.29, 0.025], ['#c8553d', 0.3, 0.035]].map(([c, w, h], i, all) => {
      const y = all.slice(0, i).reduce((sum, b) => sum + (b[2] as number), 0) + (h as number) / 2;
      return <Box key={c as string} p={[0, y, 0]} s={[w as number, h as number, 0.22]} rot={[0, i * 0.12, 0]} color={c as string} />;
    })}
  </group>
);

const Sticky = ({p, color, rot = 0}: {p: V3; color: string; rot?: number}) => (
  <Box p={p} s={[0.075, 0.003, 0.075]} rot={[0, rot, 0]} color={color} />
);

const CorkBoard = ({p}: {p: V3}) => (
  <group position={p}>
    <Box p={[0, 0, 0]} s={[0.7, 0.5, 0.03]} color="#c69a6b" />
    {Array.from({length: 6}, (_, i) => (
      <group key={i} position={[-0.22 + (i % 3) * 0.22, 0.11 - Math.floor(i / 3) * 0.22, 0.02]} rotation={[0, 0, (hash(i + 4) - 0.5) * 0.25]}>
        <Box p={[0, 0, 0]} s={[0.13, 0.13, 0.006]} color={STICKY[i % STICKY.length]} />
        <Ball p={[0, 0.05, 0.008]} r={0.008} color="#e0503f" />
      </group>
    ))}
  </group>
);

const Curtain = ({x}: {x: number}) => (
  <group position={[x, 0.72, R.back + 0.08]}>
    {Array.from({length: 4}, (_, i) => (
      <mesh key={i} position={[(i - 1.5) * 0.06, 0, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 1.5, 16]} />
        <Skin color={i % 2 ? '#c9654c' : '#d8775b'} />
      </mesh>
    ))}
  </group>
);

const CeilingLight = () => (
  <group position={[0.2, R.top - 0.02, 0.9]}>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.22, 40]} />
      <meshBasicMaterial color="#fff0d2" toneMapped={false} />
    </mesh>
  </group>
);

const WallClock = ({p}: {p: V3}) => (
  <group position={p}>
    <Cyl p={[0, 0, 0]} r={0.15} h={0.04} round={0.015} color="#3b2a22" rot={[Math.PI / 2, 0, 0]} />
    <Cyl p={[0, 0, 0.015]} r={0.128} h={0.025} round={0.004} color="#fbf4e6" rot={[Math.PI / 2, 0, 0]} />
    <Limb a={[0, 0, 0.03]} b={[0, 0.08, 0.03]} r={0.005} color="#2a2220" />
    <Limb a={[0, 0, 0.03]} b={[0.055, -0.02, 0.03]} r={0.006} color="#2a2220" />
  </group>
);

export const CozyRoom = () => (
  <group>
    <color attach="background" args={['#2a1c18']} />
    <fog attach="fog" args={['#3a2722', 3.2, 8]} />
    <hemisphereLight args={['#ffe2c2', '#5b3b2c', 0.75]} />
    {/* мягкий тёплый свет со стороны зрителя: лица не проваливаются в тень */}
    <directionalLight position={[1.2, 1.5, 2.4]} intensity={1.15} color="#ffe0c2" />
    {/* холодный сумеречный свет из окна — контровой, отделяет головы от фона */}
    <directionalLight position={[0.4, 1.1, -2.4]} intensity={0.9} color="#9fb6ff" />
    <Room />
    <Window p={[0.3, 0.72, R.back + 0.01]} w={1.3} h={0.95} theme={SKYLINES.dusk} frame="#f2e6d3" panes={2} />
    <Curtain x={-0.48} />
    <Curtain x={1.08} />
    <FairyLights from={[-0.6, 1.32, R.back + 0.06]} to={[1.2, 1.32, R.back + 0.06]} sag={0.12} count={15} />
    <Bookshelf p={[-1.25, 0.45, R.back + 0.02]} rows={2} width={0.8} />
    <CorkBoard p={[1.75, 0.75, R.back + 0.02]} />
    <WallClock p={[-1.3, 1.35, R.back + 0.03]} />
    {/* за спиной героя: высокий стеллаж, постеры и гирлянда — их видно на его крупных планах */}
    <Bookshelf p={[-0.35, R.floor + 0.02, R.front - 0.02]} ry={Math.PI} rows={5} width={1.2} />
    <Poster p={[0.75, 0.62, R.front - 0.02]} ry={Math.PI} w={0.5} h={0.7} colors={['#2f4f6f', '#f2b84b', '#e8dcc6']} />
    <Poster p={[1.4, 0.5, R.front - 0.02]} ry={Math.PI} w={0.4} h={0.5} colors={['#e7c9a4', '#c8553d', '#3d4f7a']} />
    <FairyLights from={[0.4, 1.3, R.front - 0.05]} to={[1.9, 1.25, R.front - 0.05]} sag={0.15} count={13} />
    <Plant p={[1.95, R.floor, R.front - 0.35]} pot="#d9744a" size={1.2} />
    <Poster p={[R.left + 0.02, 0.55, 0.6]} ry={Math.PI / 2} w={0.6} h={0.8} colors={['#3d4f7a', '#ff9f6b', '#f4ead9']} />
    <Poster p={[R.right - 0.02, 0.6, 0.5]} ry={-Math.PI / 2} w={0.55} h={0.75} colors={['#4c8c5a', '#f2e6d3', '#e0a83c']} />
    <CeilingLight />
    <Desk color="#a8734d" legs="#6e4a33" />
    <DeskLamp p={[-1.0, 0, -0.3]} />
    <PencilCup p={[0.82, 0, -0.3]} />
    <Glass p={[1.02, 0, 0.18]} />
    <BookStack p={[-1.0, 0, 0.32]} />
    <Sticky p={[0.62, 0.002, 0.36]} color={STICKY[0]} rot={0.2} />
    <Sticky p={[0.7, 0.004, 0.42]} color={STICKY[1]} rot={-0.15} />
    <Plant p={[1.08, 0, -0.32]} pot="#f2e6d3" size={0.35} />
  </group>
);
