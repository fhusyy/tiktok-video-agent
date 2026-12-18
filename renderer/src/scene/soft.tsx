/* eslint-disable ts-patterns/no-magic-numbers -- построение гладкой геометрии: число сегментов, доли скругления и коэффициенты формы — данные моделей */
// Гладкие «виниловые» формы: скруглённые коробки и цилиндры, капсулы, суперэллипсоиды. Из них собрано всё в кадре.
import {createContext, useContext, useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];

// Одинаковые детали (книги, банки, стикеры) делят одну геометрию
const cache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  const found = cache.get(key) ?? make();
  cache.set(key, found);
  return found;
};

const MAX_ROUND = 0.03;
const ROUND_SHARE = 0.32;

export const roundedBox = (s: V3, round?: number) => {
  const thin = Math.min(...s);
  const r = Math.min(round ?? Math.min(thin * ROUND_SHARE, MAX_ROUND), thin * 0.499);
  return cached(`box/${s.join('/')}/${r}`, () => new RoundedBoxGeometry(...s, r > 0.02 ? 6 : 3, r));
};

// Цилиндр или усечённый конус со скруглёнными кромками
export const roundedCylinder = (top: number, bottom: number, h: number, round?: number, seg = 40) => {
  const r = Math.min(round ?? Math.min(top, bottom, h) * 0.3, h * 0.49, top * 0.95, bottom * 0.95);
  return cached(`cyl/${top}/${bottom}/${h}/${r}/${seg}`, () => {
    const arc = (cx: number, cy: number, from: number) =>
      Array.from({length: 7}, (_, i) => {
        const a = from + (i / 6) * (Math.PI / 2);
        return new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      });
    const profile = [
      new THREE.Vector2(0, -h / 2),
      ...arc(bottom - r, -h / 2 + r, -Math.PI / 2),
      ...arc(top - r, h / 2 - r, 0),
      new THREE.Vector2(0, h / 2),
    ];
    return new THREE.LatheGeometry(profile, seg);
  });
};

export const ball = (seg = 32) => cached(`ball/${seg}`, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)));

// Тело вращения по плавной кривой через опорные точки [радиус, высота]
export const spun = (key: string, points: readonly (readonly [number, number])[]) =>
  cached(`spun/${key}`, () => {
    const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
    const profile = curve.getPoints(56).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
    return new THREE.LatheGeometry(profile, 56);
  });

// ---------- Суперэллипсоид: |x/a|^n + |y/b|^n + |z/c|^n = 1. n = 2 — эллипсоид, n = 5 — подушка с мягкими углами ----------
export type Blob = {readonly a: number; readonly b: number; readonly c: number; readonly n: number};

const reach = ({a, b, c, n}: Blob, x: number, y: number, z: number) =>
  Math.pow(Math.pow(Math.abs(x / a), n) + Math.pow(Math.abs(y / b), n) + Math.pow(Math.abs(z / c), n), -1 / n);

// Высота передней поверхности в точке (x, y): сюда сажаются глаза, рот и брови
export const frontZ = ({a, b, c, n}: Blob, x: number, y: number) =>
  c * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x / a), n) - Math.pow(Math.abs(y / b), n)), 1 / n);

const mapVertices = (g: THREE.BufferGeometry, place: (v: THREE.Vector3) => THREE.Vector3) => {
  const pos = g.getAttribute('position');
  Array.from({length: pos.count}, (_, i) => {
    const v = place(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
    return pos.setXYZ(i, v.x, v.y, v.z);
  });
  pos.needsUpdate = true;
  return g;
};

const slope = (v: number, size: number, n: number) => (Math.sign(v) * Math.pow(Math.abs(v / size), n - 1)) / size;

export const blobGeometry = (blob: Blob) =>
  cached(`blob/${blob.a}/${blob.b}/${blob.c}/${blob.n}`, () => {
    const g = mapVertices(new THREE.BoxGeometry(2, 2, 2, 28, 28, 28), (v) => {
      // tan выравнивает сетку: без него вершины сгущаются у углов куба
      const d = new THREE.Vector3(...v.toArray().map((k) => Math.tan(k * (Math.PI / 4)))).multiply(
        new THREE.Vector3(blob.a, blob.b, blob.c),
      );
      return d.multiplyScalar(reach(blob, d.x, d.y, d.z));
    });
    const pos = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    Array.from({length: pos.count}, (_, i) => {
      const m = new THREE.Vector3(
        slope(pos.getX(i), blob.a, blob.n),
        slope(pos.getY(i), blob.b, blob.n),
        slope(pos.getZ(i), blob.c, blob.n),
      ).normalize();
      return normal.setXYZ(i, m.x, m.y, m.z);
    });
    return g;
  });

type CapProps = {blob: Blob; up: 1 | -1; tilt: number; angle: number; thick: number};

// Шапка поверх суперэллипсоида: волосы (up = 1) и борода (up = -1). tilt наклоняет её назад, край сходит на нет
export const capGeometry = ({blob, up, tilt, angle, thick}: CapProps) =>
  cached(`cap/${blob.a}/${blob.b}/${up}/${tilt}/${angle}/${thick}`, () => {
    const turn = new THREE.Matrix4()
      .makeRotationX(up === 1 ? -tilt : Math.PI + tilt)
      .multiply(new THREE.Matrix4().makeRotationY(up === 1 ? Math.PI / 2 : -Math.PI / 2));
    const g = mapVertices(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, angle), (v) => {
      const rim = Math.acos(Math.min(1, v.y)) / angle;
      const d = v.applyMatrix4(turn);
      const puff = 0.99 + thick * Math.sqrt(Math.max(0, 1 - Math.pow(rim, 6)));
      return d.multiplyScalar(reach(blob, d.x, d.y, d.z) * puff);
    });
    g.computeVertexNormals();
    return g;
  });

// ---------- Готовые детали ----------

// Мультяшная заливка: свет ложится тремя-четырьмя мягкими ступенями, как в рисованной анимации
const TOON_STEPS = [0.42, 0.62, 0.84, 1];
let toonRamp: THREE.DataTexture | undefined;
const ramp = () => {
  if (!toonRamp) {
    const data = new Uint8Array(TOON_STEPS.flatMap((v) => [v * 255, v * 255, v * 255, 255]));
    toonRamp = new THREE.DataTexture(data, TOON_STEPS.length, 1, THREE.RGBAFormat);
    toonRamp.minFilter = THREE.NearestFilter;
    toonRamp.magFilter = THREE.NearestFilter;
    toonRamp.needsUpdate = true;
  }
  return toonRamp;
};

// Контур рисованного персонажа: та же форма, раздутая по нормалям и вывернутая наизнанку. Толщина растёт
// с расстоянием до камеры, поэтому на общем и на крупном плане линия выглядит примерно одинаковой
const outlineMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: {width: {value: 0.0032}, color: {value: new THREE.Color('#1d1424')}},
  vertexShader: `
    uniform float width;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vec3 n = normalize(mat3(modelMatrix) * normal);
      world.xyz += n * width * min(length(cameraPosition - world.xyz), 2.2);
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }`,
});

// Контур включается для персонажей: декорации остаются мягкими, герои читаются на любом фоне
export const OutlineContext = createContext(false);

export type Finish = {color: string; rough?: number; glow?: number; coat?: number; metal?: number};

// rough, coat и metal остались от «пластикового» вида: мультяшной заливке они не нужны, но сцены их передают
export const Skin = ({color, glow = 0}: Finish) => (
  <meshToonMaterial color={color} gradientMap={ramp()} emissive={color} emissiveIntensity={glow} />
);

export const Hull = ({geometry}: {geometry: THREE.BufferGeometry}) =>
  useContext(OutlineContext) ? <mesh geometry={geometry} material={outlineMaterial} /> : null;

type Placement = {p: V3; rot?: V3};

export const Box = ({p, s, rot, round, ...finish}: Placement & Finish & {s: V3; round?: number}) => (
  <group position={p} rotation={rot}>
    <mesh geometry={roundedBox(s, round)} castShadow receiveShadow>
      <Skin {...finish} />
    </mesh>
    <Hull geometry={roundedBox(s, round)} />
  </group>
);

export const Cyl = ({p, r, r2 = r, h, seg, rot, round, ...finish}: Placement & Finish & {r: number; r2?: number; h: number; seg?: number; round?: number}) => (
  <group position={p} rotation={rot}>
    <mesh geometry={roundedCylinder(r, r2, h, round, seg)} castShadow receiveShadow>
      <Skin {...finish} />
    </mesh>
    <Hull geometry={roundedCylinder(r, r2, h, round, seg)} />
  </group>
);

export const Ball = ({p, r, rot, ...finish}: Placement & Finish & {r: number | V3}) => (
  <group position={p} rotation={rot} scale={r}>
    <mesh geometry={ball()} castShadow receiveShadow>
      <Skin {...finish} />
    </mesh>
    <Hull geometry={ball()} />
  </group>
);

export const BlobMesh = ({p, blob, rot, ...finish}: Placement & Finish & {blob: Blob}) => (
  <group position={p} rotation={rot}>
    <mesh geometry={blobGeometry(blob)} castShadow receiveShadow>
      <Skin {...finish} />
    </mesh>
    <Hull geometry={blobGeometry(blob)} />
  </group>
);

const UP = new THREE.Vector3(0, 1, 0);

// Капсула от точки a до точки b: руки, ноги, шнурки, антенны
export const Limb = ({a, b, r, ...finish}: Finish & {a: V3; b: V3; r: number}) => {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const length = dir.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
  // Длина меняется вместе с позой, поэтому цилиндр тянется масштабом, а концы закрывают шары
  const tube = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), []);
  return (
    <group>
      <group position={from.clone().addScaledVector(dir, 0.5)} quaternion={turn} scale={[r, length, r]}>
        <mesh geometry={tube} castShadow receiveShadow>
          <Skin {...finish} />
        </mesh>
        <Hull geometry={tube} />
      </group>
      <Ball p={a} r={r} {...finish} />
      <Ball p={b} r={r} {...finish} />
    </group>
  );
};
