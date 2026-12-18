/* eslint-disable ts-patterns/no-magic-numbers -- декорация офиса: координаты, размеры и цвета предметов — это данные сцены */
import {SKYLINES} from '../textures';
import {Ball, Box, Clock, Cyl, Desk, Mug, Plant, ROOM, Shell, Sun, Window, type V3} from './shared';

const STICKY = ['#ffd84d', '#ff8fb1', '#7fd6c2', '#8fb8ff'];
const BINDERS = ['#e0604c', '#3f7fb5', '#f0b03f', '#4f9d7c', '#7a64b0'];

const Shelf = ({p}: {p: V3}) => (
  <group position={p}>
    {[0, 0.45, 0.9].map((y) => (
      <group key={y} position={[0, y, 0]}>
        <Box p={[0, 0, 0]} s={[1.1, 0.04, 0.3]} color="#b98d63" />
        {Array.from({length: 8}, (_, i) => (
          <Box
            key={i}
            p={[-0.45 + i * 0.12, 0.17, 0.02]}
            s={[0.09, 0.3 - (i % 3) * 0.03, 0.2]}
            color={BINDERS[(i + Math.round(y * 10)) % BINDERS.length]}
          />
        ))}
      </group>
    ))}
  </group>
);

// Доска со стикерами на левой стене
const Whiteboard = () => (
  <group position={[ROOM.left + 0.04, 0.75, -0.3]} rotation={[0, Math.PI / 2, 0]}>
    <Box p={[0, 0, -0.01]} s={[1.9, 1.1, 0.03]} color="#8c97a3" />
    <Box p={[0, 0, 0.01]} s={[1.8, 1, 0.03]} color="#fbfcfd" />
    {Array.from({length: 12}, (_, i) => (
      <Box
        key={i}
        p={[-0.7 + (i % 4) * 0.4, 0.3 - Math.floor(i / 4) * 0.29, 0.035]}
        s={[0.2, 0.18, 0.01]}
        color={STICKY[(i * 3) % STICKY.length]}
        rot={[0, 0, ((i % 3) - 1) * 0.08]}
      />
    ))}
  </group>
);

const Workplace = ({p, ry}: {p: V3; ry: number}) => (
  <group position={p} rotation={[0, ry, 0]}>
    <Box p={[0, -0.03, 0]} s={[1.3, 0.05, 0.6]} color="#e6d3b3" />
    <Box p={[-0.6, -0.43, 0]} s={[0.05, 0.75, 0.5]} color="#cfd6dc" />
    <Box p={[0.6, -0.43, 0]} s={[0.05, 0.75, 0.5]} color="#cfd6dc" />
    <Box p={[0, 0.25, -0.1]} s={[0.6, 0.36, 0.03]} color="#2b3038" />
    <Box p={[0, 0.25, -0.082]} s={[0.55, 0.31, 0.005]} color="#5fa8ff" glow={0.5} />
    <Cyl p={[0, 0.04, -0.1]} r={0.03} h={0.1} color="#2b3038" />
  </group>
);

export const Office = () => (
  <group>
    <color attach="background" args={['#dfe8ee']} />
    <hemisphereLight args={['#eef6ff', '#c09a74', 1.2]} />
    <Sun p={[1.6, 2.6, 2.2]} color="#ffe9cc" intensity={2} />
    <directionalLight position={[-2, 1.4, -2]} intensity={0.7} color="#cfe6ff" />
    <Shell
      back="#eef1f2"
      side="#dfe6e9"
      front="#2f6f7c"
      ceiling="#f7f9fa"
      floor={<meshStandardMaterial color="#8c99a8" roughness={1} />}
    />
    <Window p={[0, 0.75, ROOM.back + 0.03]} w={4.2} h={1.7} theme={SKYLINES.day} frame="#ffffff" panes={4} />
    <Box p={[0, -0.5, ROOM.back + 0.2]} s={[4.2, 0.55, 0.35]} color="#f5f6f6" />
    <Plant p={[1.75, -0.8, -1.5]} pot="#d9734e" size={1.25} />
    <Plant p={[-2.3, -0.8, -1.6]} pot="#f2f2ee" size={1.15} />
    <Whiteboard />
    <Workplace p={[2.3, 0, 0.6]} ry={-Math.PI / 2} />

    {/* за спиной человека */}
    <Shelf p={[-1.1, 0.1, ROOM.front - 0.2]} />
    <Clock p={[0.75, 1.15, ROOM.front - 0.05]} rot={[0, Math.PI, 0]} />
    <Plant p={[1.15, -0.8, ROOM.front - 0.5]} pot="#f2f2ee" size={1.3} />

    {[-1.1, 1.1].map((x) => (
      <Box key={x} p={[x, ROOM.top - 0.04, 0]} s={[0.5, 0.04, 2.4]} color="#ffffff" glow={0.9} />
    ))}

    <Desk color="#cf9f68" legs="#eceff1" />
    <Mug p={[0.82, 0, -0.22]} color="#ff7a59" />
    <group position={[-0.9, 0, -0.25]}>
      <Cyl p={[0, 0.06, 0]} r={0.05} h={0.12} color="#39424e" />
      {['#ffd84d', '#4f8bff', '#e0604c'].map((color, i) => (
        <Cyl key={color} p={[-0.02 + i * 0.02, 0.15, 0.01 * i]} r={0.007} h={0.14} color={color} rot={[0.1 * i, 0, 0.12 - i * 0.12]} />
      ))}
    </group>
    <Box p={[0.92, 0.015, 0.25]} s={[0.22, 0.03, 0.3]} color="#ffffff" rot={[0, 0.2, 0]} />
    <Ball p={[-0.72, 0.03, -0.1]} r={0.03} color="#ffffff" />
  </group>
);
