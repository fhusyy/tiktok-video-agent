/* eslint-disable ts-patterns/no-magic-numbers -- 3D-декорация: координаты, размеры и цвета предметов — это данные сцены */
import {useMemo} from 'react';
import * as THREE from 'three';
import {hash} from '../../layout';
import {glowTexture, skylineTexture, SKYLINES} from '../textures';
import {Limb} from '../soft';
import {Cyl, Desk, Mug} from './shared';

const CITY_RADIUS = 6;
const WINDOW_RADIUS = 3.2;
const MULLIONS = 14;
const BOKEH_COUNT = 26;

const City = () => {
  const tex = useMemo(() => {
    const t = skylineTexture(7, SKYLINES.night);
    t.repeat.set(3, 1);
    return t;
  }, []);
  return (
    <mesh position={[0, 0.9, 0]}>
      <cylinderGeometry args={[CITY_RADIUS, CITY_RADIUS, 5, 48, 1, true]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} toneMapped={false} />
    </mesh>
  );
};

// Рамы панорамного окна: вертикальные стойки по кругу и подоконник
const WindowFrame = () => (
  <group>
    {Array.from({length: MULLIONS}, (_, i) => {
      const a = (i / MULLIONS) * Math.PI * 2;
      return (
        <mesh key={i} position={[Math.sin(a) * WINDOW_RADIUS, 0.9, Math.cos(a) * WINDOW_RADIUS]} rotation={[0, a, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 4, 20]} />
          <meshStandardMaterial color="#0a0c14" roughness={0.9} />
        </mesh>
      );
    })}
    <mesh position={[0, -0.45, 0]}>
      <cylinderGeometry args={[WINDOW_RADIUS + 0.05, WINDOW_RADIUS + 0.05, 0.06, 48, 1, true]} />
      <meshStandardMaterial color="#0d1018" side={THREE.DoubleSide} />
    </mesh>
  </group>
);

// Расфокусированные огни за стеклом
const Bokeh = () => {
  const tex = useMemo(glowTexture, []);
  return (
    <group>
      {Array.from({length: BOKEH_COUNT}, (_, i) => {
        const a = hash(i) * Math.PI * 2;
        const r = WINDOW_RADIUS + 0.4 + hash(i + 50) * 1.5;
        const warm = hash(i + 9) > 0.35;
        const size = 0.15 + hash(i + 3) * 0.35;
        return (
          <sprite key={i} position={[Math.sin(a) * r, 0.1 + hash(i + 21) * 1.6, Math.cos(a) * r]} scale={[size, size, size]}>
            <spriteMaterial
              map={tex}
              color={warm ? '#ffbb66' : '#8fb4ff'}
              transparent
              opacity={0.25 + hash(i + 33) * 0.3}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        );
      })}
    </group>
  );
};

const Lamp = () => {
  const glow = useMemo(glowTexture, []);
  return (
    <group position={[-0.95, 0, -0.35]}>
      <Cyl p={[0, 0.015, 0]} r={0.09} r2={0.1} h={0.03} color="#e0a73c" rough={0.4} />
      <Limb a={[0, 0.03, 0]} b={[0, 0.47, 0]} r={0.011} color="#e0a73c" rough={0.4} />
      <Limb a={[0, 0.47, 0]} b={[0.06, 0.535, 0.04]} r={0.011} color="#e0a73c" rough={0.4} />
      <mesh position={[0.07, 0.5, 0.05]} rotation={[0.3, 0, -0.5]} castShadow>
        <cylinderGeometry args={[0.035, 0.115, 0.14, 48, 1, true]} />
        <meshStandardMaterial color="#e0a73c" side={THREE.DoubleSide} roughness={0.45} />
      </mesh>
      <mesh position={[0.1, 0.45, 0.07]}>
        <sphereGeometry args={[0.035, 24, 18]} />
        <meshBasicMaterial color="#fff2c4" toneMapped={false} />
      </mesh>
      <sprite position={[0.1, 0.45, 0.07]} scale={[0.6, 0.6, 0.6]}>
        <spriteMaterial map={glow} color="#ffb35c" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight
        position={[0.12, 0.42, 0.1]}
        color="#ffae5e"
        intensity={3.4}
        distance={3.5}
        decay={1.6}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.002}
      />
    </group>
  );
};

export const NightRoom = () => (
  <group>
    <color attach="background" args={['#05070f']} />
    <fog attach="fog" args={['#0a0f22', 3, 9]} />
    <hemisphereLight args={['#6478c8', '#3a2620', 1.1]} />
    <directionalLight position={[2, 3, 3]} intensity={0.35} color="#8aa0ff" />
    {/* мягкий фронтальный свет со стороны зрителя, чтобы лица не уходили в тень */}
    <directionalLight position={[0.3, 1.2, 2.5]} intensity={1.35} color="#ffe2c8" />
    {/* контровой холодный свет от города — отделяет силуэты от фона */}
    <directionalLight position={[-1.5, 1, -2.5]} intensity={0.9} color="#7f9bff" />
    <City />
    <WindowFrame />
    <Bokeh />
    <mesh position={[0, -0.8, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[12, 12]} />
      <meshStandardMaterial color="#2a2126" roughness={1} />
    </mesh>
    <Desk color="#6b4430" legs="#2a1c15" />
    <Lamp />
    <Mug p={[0.75, 0, -0.25]} color="#d9d4cc" />
  </group>
);
