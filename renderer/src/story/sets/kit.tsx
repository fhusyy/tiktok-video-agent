/* eslint-disable ts-patterns/no-magic-numbers -- общие детали декораций: координаты и цвета — данные рисунка */
import type {ReactNode} from 'react';
import {hash} from '../../layout';
import {darker, ink, lighter} from '../color';
import type {Light} from '../color';
import type {DayTime} from '../types';

export type SetProps = {time: DayTime; frame: number; uid: string; far: (depth: number) => string};
export type SetDef = {
  light: Record<DayTime, Light>;
  Back: (p: SetProps) => ReactNode;
  Front?: (p: SetProps) => ReactNode; // мебель, за которой стоят персонажи
};

export const FLOOR_Y = 1215;
const LEFT = -460;
const WIDTH = 2000;

type BoxProps = {x: number; y: number; w: number; h: number; c: string; r?: number; line?: number; children?: ReactNode};
// Прямоугольный предмет с мягким объёмом: светлый верх, тёмный низ, цветной контур
export const Box = ({x, y, w, h, c, r = 8, line = 6, children}: BoxProps) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width={w} height={h} rx={r} fill={c} stroke={ink(c)} strokeWidth={line} />
    <rect x={line / 2} y={line / 2} width={w - line} height={Math.min(h * 0.16, 16)} rx={r * 0.6} fill={lighter(c, 0.4)} opacity={0.55} />
    <rect x={line / 2} y={h - Math.min(h * 0.2, 26)} width={w - line} height={Math.min(h * 0.2, 26) - line / 2} rx={r * 0.6} fill={darker(c, 0.5)} opacity={0.3} />
    {children}
  </g>
);

type WallProps = {uid: string; top: string; bottom: string; floor: string; children?: ReactNode};
export const Room = ({uid, top, bottom, floor, children}: WallProps) => (
  <>
    <defs>
      <linearGradient id={`${uid}wall`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={top} />
        <stop offset="100%" stopColor={bottom} />
      </linearGradient>
      <linearGradient id={`${uid}floor`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={darker(floor, 0.3)} />
        <stop offset="30%" stopColor={floor} />
        <stop offset="100%" stopColor={darker(floor, 0.62)} />
      </linearGradient>
    </defs>
    <rect x={LEFT} y={-400} width={WIDTH} height={FLOOR_Y + 400} fill={`url(#${uid}wall)`} />
    {children}
    <rect x={LEFT} y={FLOOR_Y} width={WIDTH} height={1100} fill={`url(#${uid}floor)`} />
    <rect x={LEFT} y={FLOOR_Y - 34} width={WIDTH} height={36} fill={lighter(bottom, 0.22)} stroke={ink(bottom)} strokeWidth={5} />
  </>
);

// Доски пола сходятся к точке за спинами персонажей
export const Planks = ({color}: {color: string}) => (
  <g stroke={darker(color, 0.5)} strokeWidth={5} opacity={0.45}>
    {Array.from({length: 13}, (_, i) => <line key={i} x1={540 + (i - 6) * 150} y1={FLOOR_Y} x2={540 + (i - 6) * 330} y2={2100} />)}
    <path d={`M ${LEFT} 1300 H 1600 M ${LEFT} 1420 H 1600 M ${LEFT} 1600 H 1600`} opacity={0.5} />
  </g>
);

export const SKY: Record<DayTime, readonly [string, string]> = {
  day: ['#4fb4ea', '#d8f3f7'],
  evening: ['#4a3b8f', '#ff9d6c'],
  night: ['#0d1238', '#3b3f86'],
};

// Три ряда домов, от дальнего к ближнему
const HOUSES: Record<DayTime, readonly [string, string, string]> = {
  day: ['#a9cfdd', '#7fb0c6', '#5b8ea9'],
  evening: ['#b5678a', '#7c4a80', '#4b3169'],
  night: ['#2b2f6b', '#1f2255', '#161840'],
};
const ROWS = [{base: 0.5, tall: 0.26, wide: 0.13}, {base: 0.66, tall: 0.3, wide: 0.17}, {base: 0.84, tall: 0.34, wide: 0.2}] as const;

type CityProps = {uid: string; time: DayTime; x: number; y: number; w: number; h: number; seed: number; frame: number; unit?: number};
// Город: небо, светило и три ряда домов с окнами
export const City = ({uid, time, x, y, w, h, seed, frame, unit = w}: CityProps) => {
  const [top, bottom] = SKY[time];
  const id = `${uid}sky${seed}`;
  const rows = ROWS.map((row, i) => ({...row, c: HOUSES[time][i]}));
  return (
    <g>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={top} />
        <stop offset="100%" stopColor={bottom} />
      </linearGradient>
      <rect x={x} y={y} width={w} height={h} fill={`url(#${id})`} />
      {time === 'night' && Array.from({length: 26}, (_, i) => (
        <circle key={i} cx={x + hash(seed + i) * w} cy={y + hash(seed + i * 3) * h * 0.5} r={1.6 + hash(i) * 2.4} fill="#fff" opacity={0.45 + 0.45 * Math.sin(frame * 0.06 + i * 1.9)} />
      ))}
      <circle cx={x + w * 0.74} cy={y + h * 0.24} r={w * 0.14} fill={time === 'night' ? '#dfe6ff' : '#fff1b0'} opacity={0.2} />
      <circle cx={x + w * 0.74} cy={y + h * 0.24} r={w * 0.08} fill={time === 'night' ? '#eef2ff' : '#ffe68a'} />
      {rows.map((row, k) => Array.from({length: Math.ceil(w / (unit * row.wide)) + 1}, (_, i) => {
        const bw = unit * row.wide;
        const bh = h * (row.tall * (0.5 + hash(seed + k * 31 + i * 7) * 0.8)) + h * (1 - row.base);
        const bx = x + i * bw - bw * 0.3;
        return (
          <g key={`${k}-${i}`}>
            <rect x={bx} y={y + h - bh} width={bw * 0.94} height={bh} fill={row.c} />
            {k > 0 && Array.from({length: 24}, (_w, n) => {
              const [cx, cy] = [n % 3, Math.floor(n / 3)];
              const on = hash(seed + k * 100 + i * 17 + n) > (time === 'day' ? 0.25 : 0.45);
              const wy = y + h - bh + bw * 0.18 + cy * bw * 0.34;
              return on && wy < y + h - 4 ? <rect key={n} x={bx + bw * (0.14 + cx * 0.27)} y={wy} width={bw * 0.15} height={bw * 0.18} rx={2} fill={time === 'day' ? '#d6f1f8' : '#ffd884'} opacity={time === 'day' ? 0.5 : 0.85} /> : null;
            })}
          </g>
        );
      }))}
    </g>
  );
};

type WindowProps = CityProps & {frameColor: string; curtain?: string; shift: string};
export const Window = ({frameColor, curtain, shift, ...city}: WindowProps) => {
  const {x, y, w, h, uid, seed} = city;
  const clip = `${uid}win${seed}`;
  return (
    <g>
      <clipPath id={clip}><rect x={x} y={y} width={w} height={h} rx={6} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <g transform={shift}><City {...city} x={x - 60} w={w + 120} /></g>
        <path d={`M ${x + w * 0.1} ${y} L ${x + w * 0.34} ${y} L ${x + w * 0.04} ${y + h} L ${x - w * 0.2} ${y + h} Z M ${x + w * 0.46} ${y} L ${x + w * 0.54} ${y} L ${x + w * 0.24} ${y + h} L ${x + w * 0.16} ${y + h} Z`} fill="#fff" opacity={0.13} />
      </g>
      <g fill="none" stroke={ink(frameColor)} strokeLinejoin="round">
        <path d={`M ${x} ${y} h ${w} v ${h} h ${-w} Z M ${x + w / 2} ${y} v ${h} M ${x} ${y + h * 0.4} h ${w}`} strokeWidth={26} />
        <path d={`M ${x} ${y} h ${w} v ${h} h ${-w} Z M ${x + w / 2} ${y} v ${h} M ${x} ${y + h * 0.4} h ${w}`} strokeWidth={15} stroke={frameColor} />
      </g>
      <Box x={x - 34} y={y + h + 4} w={w + 68} h={26} c={frameColor} />
      {curtain && [-1, 1].map((side) => {
        const cx = side < 0 ? x - 46 : x + w + 46;
        const inner = side < 0 ? 1 : -1;
        return (
          <g key={side}>
            <path d={`M ${cx} ${y - 50} H ${cx + inner * 150} C ${cx + inner * 150} ${y + h * 0.4} ${cx + inner * 100} ${y + h * 0.7} ${cx + inner * 78} ${y + h + 56} H ${cx} Z`} fill={curtain} stroke={ink(curtain)} strokeWidth={6} strokeLinejoin="round" />
            {[38, 78, 116].map((f) => <path key={f} d={`M ${cx + inner * f} ${y - 40} Q ${cx + inner * f} ${y + h * 0.5} ${cx + inner * f * 0.6} ${y + h + 46}`} fill="none" stroke={darker(curtain, 0.4)} strokeWidth={7} opacity={0.5} />)}
          </g>
        );
      })}
      {curtain && <Box x={x - 80} y={y - 70} w={w + 160} h={22} c="#c98b4e" r={11} />}
    </g>
  );
};

export const Plant = ({x, y, s = 1, frame}: {x: number; y: number; s?: number; frame: number}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {[-58, -34, -10, 14, 38, 62].map((r, i) => (
      <g key={r} transform={`rotate(${r + Math.sin(frame * 0.03 + i) * 1.6} 0 -70)`}>
        <path d="M 0 -70 C -34 -130 -26 -210 0 -250 C 26 -210 34 -130 0 -70 Z" fill={i % 2 ? '#3fa065' : '#57bd78'} stroke={ink('#3fa065')} strokeWidth={6} strokeLinejoin="round" />
        <path d="M 0 -80 V -220" stroke="#2f7d4e" strokeWidth={4} opacity={0.7} />
      </g>
    ))}
    <path d="M -56 -86 H 56 L 42 0 H -42 Z" fill="#e0764f" stroke={ink('#e0764f')} strokeWidth={7} strokeLinejoin="round" />
    <rect x={-62} y={-98} width={124} height={26} rx={8} fill="#ef8d63" stroke={ink('#e0764f')} strokeWidth={7} />
  </g>
);

export const Glow = ({id, x, y, r, c, o}: {id: string; x: number; y: number; r: number; c: string; o: number}) => (
  <>
    <radialGradient id={id}>
      <stop offset="0%" stopColor={c} stopOpacity={o} />
      <stop offset="100%" stopColor={c} stopOpacity={0} />
    </radialGradient>
    <circle cx={x} cy={y} r={r} fill={`url(#${id})`} />
  </>
);

export const Pendant = ({id, x, len, c, warm = 0.5}: {id: string; x: number; len: number; c: string; warm?: number}) => (
  <g>
    <line x1={x} y1={-400} x2={x} y2={len} stroke="#2a2038" strokeWidth={7} />
    <Glow id={id} x={x} y={len + 70} r={360} c="#ffd98a" o={warm} />
    <path d={`M ${x - 20} ${len} H ${x + 20} C ${x + 70} ${len + 14} ${x + 96} ${len + 50} ${x + 98} ${len + 80} H ${x - 98} C ${x - 96} ${len + 50} ${x - 70} ${len + 14} ${x - 20} ${len} Z`} fill={c} stroke={ink(c)} strokeWidth={7} strokeLinejoin="round" />
    <ellipse cx={x} cy={len + 82} rx={50} ry={14} fill="#fff3c4" />
  </g>
);

// Свет для разного времени суток: день — тёплый и ровный, вечер — закатный, ночь — синяя тень и яркий контур
const light = (ambient: string, amount: number, rim: string, rimSide: -1 | 1, glow: number): Light => ({ambient, amount, rim, rimSide, glow});
export const lights = (side: -1 | 1, night: string): Record<DayTime, Light> => ({
  day: light('#fff0dc', 0.22, '#fffbe6', side, 0.6),
  evening: light('#ffc2a0', 0.42, '#ffd08a', side, 0.8),
  night: light('#8f8cd8', 0.44, night, side, 0.85),
});
