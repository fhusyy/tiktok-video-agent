/* eslint-disable ts-patterns/no-magic-numbers -- арифметика цвета: каналы 0..255 и доли смешивания */
export type Light = {ambient: string; amount: number; rim: string; rimSide: -1 | 1; glow: number};

const INK = '#1d1030';

const channels = (hex: string): readonly number[] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (c: readonly number[]): string =>
  `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

export const mix = (a: string, b: string, t: number): string => {
  const [p, q] = [channels(a), channels(b)];
  return toHex(p.map((v, i) => v + (q[i] - v) * t));
};

// Тень уходит в холодный фиолетовый, свет — в тёплый: так плоская заливка выглядит живописно
export const darker = (c: string, k = 0.25): string => mix(c, '#2b1650', k);
export const lighter = (c: string, k = 0.25): string => mix(c, '#fff3d6', k);
// Контур — не чёрный, а очень тёмный оттенок самой заливки
export const ink = (c: string): string => mix(c, INK, 0.78);

// Цвет предмета под светом сцены: умножение на цвет окружения
export const lit = (c: string, light: Light): string => {
  const [p, q] = [channels(c), channels(light.ambient)];
  return mix(c, toHex(p.map((v, i) => (v * q[i]) / 255)), light.amount);
};
