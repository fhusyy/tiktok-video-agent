/* eslint-disable ts-patterns/no-magic-numbers -- черты лица: размеры и кривизна деталей — данные моделей */
import {useMemo} from 'react';
import * as THREE from 'three';
import type {Face} from './animation';
import {Ball, frontZ, type Blob} from './soft';

type Point = readonly [number, number];
export type MouthShape = {upper: Point[]; lower: Point[]; tongue: {top: Point[]; bottom: Point[]}};

const STEPS = 28;

// Контур рта единичной ширины: уголки поднимаются в улыбке, середина открывается по голосу.
// Один и тот же контур рисуется и на объёмных лицах, и на экране робота
export const mouthShape = (smile: number, open: number): MouthShape => {
  const half = 0.5 * (1 - open * 0.22);
  const row = (t: number) => {
    const arch = Math.sqrt(Math.max(0, 1 - t * t));
    const curve = smile * 0.26 * (t * t - 0.5);
    const top = curve + arch * (0.055 + open * 0.1);
    const bottom = curve - arch * (0.055 + open * 0.52);
    return {x: t * half, top, bottom};
  };
  const at = Array.from({length: STEPS + 1}, (_, i) => (i / STEPS) * 2 - 1);
  const rows = at.map(row);
  // язык — мягкий холмик у нижней губы, уже самого рта
  const tongue = at.map((t) => {
    const {x, bottom} = row(t * 0.6);
    return {x, bottom: bottom + 0.015, top: bottom + 0.015 + Math.sqrt(1 - t * t) * open * 0.24};
  });
  return {
    upper: rows.map((r) => [r.x, r.top]),
    lower: rows.map((r) => [r.x, r.bottom]),
    tongue: {top: tongue.map((r) => [r.x, r.top]), bottom: tongue.map((r) => [r.x, r.bottom])},
  };
};

type StripProps = {top: readonly Point[]; bottom: readonly Point[]; w: number; y: number; lift: number; blob: Blob; color: string};

// Лента между двумя кривыми, посаженная на поверхность головы
const Strip = ({top, bottom, w, y, lift, blob, color}: StripProps) => {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3));
    g.setIndex(Array.from({length: STEPS}, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat());
    return g;
  }, []);
  const at = geometry.getAttribute('position');
  top.forEach((_, i) =>
    [top[i], bottom[i]].forEach(([px, py], k) => at.setXYZ(i * 2 + k, px * w, y + py * w, frontZ(blob, px * w, y + py * w) + lift)),
  );
  at.needsUpdate = true;
  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} />
    </mesh>
  );
};

type MouthProps = {blob: Blob; y: number; w: number; lift?: number; face: Face; amp: number; color: string};

export const Mouth = ({blob, y, w, lift = 0.0012, face, amp, color}: MouthProps) => {
  const open = Math.min(1, Math.max(face.jaw * 0.8, amp));
  const {upper, lower, tongue} = mouthShape(face.smile, open);
  return (
    <group>
      <Strip top={upper} bottom={lower} w={w} y={y} lift={lift} blob={blob} color={color} />
      {open > 0.12 && <Strip top={tongue.top} bottom={tongue.bottom} w={w} y={y} lift={lift + 0.0006} blob={blob} color="#d9606b" />}
    </group>
  );
};

type EyesProps = {blob: Blob; y: number; dx: number; r: number; tall: number; open: number; face: Face};

// Глянцевые глаза-бусины с двумя бликами; при улыбке снизу поддавливает щека
export const Eyes = ({blob, y, dx, r, tall, open, face}: EyesProps) => (
  <group>
    {[-dx, dx].map((x) => {
      const squint = Math.max(0, face.smile) * 0.1;
      return (
        <group key={x} position={[x, y + r * squint, frontZ(blob, x, y) - r * 0.12]} scale={[1, Math.max(0.07, open * (1 - squint)), 1]}>
          <mesh geometry={undefined} scale={[r, r * tall, r * 0.5]}>
            <sphereGeometry args={[1, 32, 24]} />
            <meshPhysicalMaterial color="#15161c" roughness={0.12} clearcoat={1} clearcoatRoughness={0.05} />
          </mesh>
          <mesh position={[r * 0.32, r * tall * 0.4, r * 0.43]} scale={[r * 0.26, r * 0.3, r * 0.1]}>
            <sphereGeometry args={[1, 20, 16]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-r * 0.28, -r * tall * 0.4, r * 0.42]} scale={[r * 0.12, r * 0.14, r * 0.06]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color="#b9c6e0" />
          </mesh>
        </group>
      );
    })}
  </group>
);

type BrowsProps = {blob: Blob; face: Face; y: number; dx: number; w: number; color: string};

// Брови: наклон «домиком» зеркально для левой и правой, асимметрия — для подозрительного прищура
export const Brows = ({blob, face, y, dx, w, color}: BrowsProps) => (
  <group>
    {[-1, 1].map((side) => {
      const by = y + face.browLift - side * face.browAsym;
      return (
        <Ball
          key={side}
          p={[side * dx, by, frontZ(blob, side * dx, by) + w * 0.02]}
          r={[w * 0.5, w * 0.13, w * 0.13]}
          rot={[0, side * 0.25, side * (face.browAngle - 0.08)]}
          color={color}
          rough={0.8}
        />
      );
    })}
  </group>
);

const makeBlush = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
};

type BlushProps = {blob: Blob; y: number; dx: number; r: number; face: Face; color: string};

export const Blush = ({blob, y, dx, r, face, color}: BlushProps) => {
  const tex = useMemo(makeBlush, []);
  return (
    <group>
      {[-1, 1].map((side) => {
        const z = frontZ(blob, side * dx, y);
        // наклон пятна по поверхности щеки
        const turn = Math.atan2(z - frontZ(blob, side * (dx + r * 0.5), y), r * 0.5);
        return (
          <mesh key={side} position={[side * dx, y, z + 0.0035]} rotation={[0, side * turn * 0.8, 0]}>
            <planeGeometry args={[r * 2, r * 1.5]} />
            <meshBasicMaterial map={tex} color={color} transparent opacity={0.55 * face.blush} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
};
