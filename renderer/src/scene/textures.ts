/* eslint-disable ts-patterns/no-magic-numbers -- процедурные текстуры: размеры в пикселях, цвета и пропорции — это данные рисунка */
import * as THREE from 'three';
import {FONT} from '../fonts';
import {hash} from '../layout';

export const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};

const toTexture = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const range = (from: number, to: number, step: number) =>
  Array.from({length: Math.max(0, Math.ceil((to - from) / step))}, (_, i) => from + i * step);

type Building = {x: number; w: number; top: number; shade: string};

// Вид за окном: палитра неба и домов и то, как светятся окна
export type SkylineTheme = {
  sky: readonly [string, string];
  shades: readonly [string, string];
  warm: string; // "r,g,b" тёплых окон
  cold: string; // "r,g,b" холодных окон
  litFrom: number; // порог: чем меньше, тем больше окон видно
};

export const SKYLINES = {
  night: {sky: ['#060a1c', '#17203f'], shades: ['#0b1029', '#0e1533'], warm: '255,212,120', cold: '170,200,255', litFrom: 0.62},
  day: {sky: ['#7fbdf0', '#dff1fb'], shades: ['#a9bccd', '#93a9bd'], warm: '214,232,245', cold: '112,139,163', litFrom: 0.15},
  dusk: {sky: ['#3d3f78', '#ff9a62'], shades: ['#3a2f55', '#4b3a63'], warm: '255,214,130', cold: '150,130,190', litFrom: 0.55},
} as const satisfies Record<string, SkylineTheme>;

const buildings = (seed: number, width: number, shades: SkylineTheme['shades']): Building[] =>
  range(0, 40, 1)
    .reduce<{list: Building[]; x: number}>(
      ({list, x}, i) => {
        const w = 40 + hash(seed + i) * 110;
        const top = 80 + hash(seed + i * 3) * 300;
        const shade = hash(seed + i * 7) > 0.5 ? shades[0] : shades[1];
        return x < width ? {list: [...list, {x, w, top, shade}], x: x + w + 4} : {list, x};
      },
      {list: [], x: 0},
    )
    .list;

// Город с окнами, слегка размытый, как на длиннофокусном объективе
export const skylineTexture = (seed: number, theme: SkylineTheme) => {
  const W = 1024;
  const H = 512;
  const [c, g] = makeCanvas(W, H);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, theme.sky[0]);
  sky.addColorStop(1, theme.sky[1]);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  buildings(seed, W, theme.shades).forEach((b) => {
    g.filter = 'none';
    g.fillStyle = b.shade;
    g.fillRect(b.x, b.top, b.w, H - b.top);
    g.filter = 'blur(1.6px)';
    range(b.top + 8, H, 14).forEach((wy) =>
      range(b.x + 6, b.x + b.w - 6, 11).forEach((wx) => {
        const r = hash(wx * 13.1 + wy * 7.7 + seed);
        g.fillStyle = r > 0.8 ? `rgba(${theme.warm},${0.55 + r * 0.4})` : `rgba(${theme.cold},${0.35 + r * 0.3})`;
        if (r > theme.litFrom) g.fillRect(wx, wy, 6, 8);
      }),
    );
  });
  g.filter = 'none';
  const t = toTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
};

// Плитка: клетка из двух цветов со швами (пол кухни, фартук, брусчатка)
export const tilesTexture = (a: string, b: string, seam: string, repeat: readonly [number, number]) => {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = seam;
  g.fillRect(0, 0, 256, 256);
  [[0, 0, a], [1, 0, b], [0, 1, b], [1, 1, a]].forEach(([x, y, color]) => {
    g.fillStyle = String(color);
    g.fillRect(Number(x) * 128 + 3, Number(y) * 128 + 3, 122, 122);
  });
  const t = toTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
};

// Фасад дома с рядами окон
export const facadeTexture = (wall: string, seed: number) => {
  const [c, g] = makeCanvas(256, 512);
  g.fillStyle = wall;
  g.fillRect(0, 0, 256, 512);
  range(0, 7, 1).forEach((r) =>
    range(0, 4, 1).forEach((k) => {
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(17 + k * 60, 21 + r * 70, 42, 50);
      g.fillStyle = hash(seed + r * 5 + k) > 0.6 ? '#ffdf9a' : '#5b6f94';
      g.fillRect(21 + k * 60, 25 + r * 70, 34, 42);
    }),
  );
  return toTexture(c);
};

// Вертикальный градиент неба для уличной сцены
export const skyTexture = (stops: readonly (readonly [number, string])[]) => {
  const [c, g] = makeCanvas(16, 512);
  const grad = g.createLinearGradient(0, 0, 0, 512);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  g.fillStyle = grad;
  g.fillRect(0, 0, 16, 512);
  return toTexture(c);
};

// Надпись на вывеске или постере
export const signTexture = (text: string, bg: string, fg: string) => {
  const [c, g] = makeCanvas(512, 128);
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg;
  g.font = `800 84px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  return toTexture(c);
};

// Мягкое пятно света для «боке» и свечения лампы
export const glowTexture = () => {
  const [c, g] = makeCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return toTexture(c);
};

export const keyboardTexture = () => {
  const [c, g] = makeCanvas(512, 256);
  g.fillStyle = '#1b1d22';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#2b2e35';
  range(0, 5, 1).forEach((r) => range(0, 14, 1).forEach((k) => g.fillRect(14 + k * 35, 14 + r * 34, 29, 28)));
  g.fillRect(140, 190, 230, 28);
  g.fillStyle = '#25282e';
  g.fillRect(186, 226, 140, 26);
  return toTexture(c);
};
