/* eslint-disable ts-patterns/no-magic-numbers -- рисунок предметов: координаты и цвета — данные модели */
import type {ReactNode} from 'react';
import {ink, lighter, lit} from './color';
import type {Light} from './color';
import type {Item} from './types';

type Paint = (hex: string) => string;
type Drawing = (c: Paint, frame: number) => ReactNode;
const edge = (c: string, w = 6) => ({stroke: ink(c), strokeWidth: w, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const});

// Каждый предмет нарисован вокруг точки хвата
const DRAWINGS: Record<Exclude<Item, 'none'>, Drawing> = {
  phone: (c) => (
    <g transform="rotate(8)">
      <rect x={-30} y={-84} width={60} height={116} rx={13} fill={c('#23253a')} {...edge('#23253a', 7)} />
      <rect x={-23} y={-76} width={46} height={98} rx={8} fill="#7fe3ff" />
      <path d="M -14 -60 H 12 M -14 -44 H 4 M -6 -26 H 14 M -14 -8 H 8" stroke="#fff" strokeWidth={7} strokeLinecap="round" opacity={0.9} />
    </g>
  ),
  bread: (c) => (
    <g transform="translate(0 -30)">
      <path d="M -92 20 C -104 -32 -70 -50 -40 -44 C -10 -60 40 -58 60 -42 C 96 -44 104 -10 92 22 Q 0 40 -92 20 Z" fill={c('#e09a4a')} {...edge('#b86f2a', 7)} />
      <path d="M -50 -30 q 14 20 4 40 M -6 -38 q 14 22 4 46 M 40 -34 q 14 20 4 42" fill="none" stroke={c('#ffe0a6')} strokeWidth={11} strokeLinecap="round" />
      <path d="M -78 -10 C -74 -30 -58 -36 -46 -34" fill="none" stroke="#ffd79a" strokeWidth={8} strokeLinecap="round" opacity={0.8} />
    </g>
  ),
  brick: (c) => (
    <g transform="translate(0 -34)">
      <path d="M -92 -18 L -62 -50 L 104 -50 L 82 -18 Z" fill={c('#f08a68')} {...edge('#c4452e', 7)} />
      <path d="M 82 -18 L 104 -50 L 104 14 L 82 46 Z" fill={c('#9c3526')} {...edge('#c4452e', 7)} />
      <rect x={-92} y={-18} width={174} height={64} rx={5} fill={c('#d4573c')} {...edge('#c4452e', 7)} />
      {[-52, -4, 44].map((x) => <ellipse key={x} cx={x + 8} cy={-34} rx={14} ry={7} fill={c('#8b2c20')} />)}
      <path d="M -78 -4 h 34 M -10 30 h 46 M 48 4 h 16" stroke={c('#b23f2a')} strokeWidth={6} strokeLinecap="round" />
    </g>
  ),
  plate: (c) => (
    <g transform="translate(0 -18)">
      <ellipse cx={0} cy={0} rx={92} ry={30} fill={c('#f5f3f0')} {...edge('#9aa2b8', 7)} />
      <ellipse cx={0} cy={-4} rx={60} ry={17} fill={c('#dfe4ee')} />
    </g>
  ),
  flower: (c) => (
    <g transform="translate(0 -10)">
      <path d="M 0 40 C -4 -10 -18 -50 -30 -78 M 0 40 C 2 -10 4 -60 4 -104 M 0 40 C 6 -10 24 -44 40 -70" fill="none" stroke={c('#3f9c54')} strokeWidth={9} strokeLinecap="round" />
      {([[-34, -92, '#ff6f91'], [4, -126, '#ff4d6d'], [46, -84, '#ff8fa8']] as const).map(([x, y, color]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          {[0, 60, 120, 180, 240, 300].map((r) => <ellipse key={r} cx={0} cy={-18} rx={14} ry={18} fill={c(color)} {...edge(color, 4)} transform={`rotate(${r})`} />)}
          <circle r={12} fill="#ffd45a" {...edge('#e0972a', 4)} />
        </g>
      ))}
      <path d="M -44 -8 L 44 -8 L 14 58 L -14 58 Z" fill={c('#fff1d8')} {...edge('#c9a56d')} />
    </g>
  ),
  cup: (c, frame) => (
    <g transform="translate(0 -26)">
      <path d="M 34 -22 C 74 -28 74 30 30 26" fill="none" stroke={ink('#ff9d5c')} strokeWidth={20} />
      <path d="M 34 -22 C 74 -28 74 30 30 26" fill="none" stroke={c('#ff9d5c')} strokeWidth={9} />
      <path d="M -40 -44 H 40 L 34 46 Q 0 58 -34 46 Z" fill={c('#ff9d5c')} {...edge('#ff9d5c', 7)} />
      <ellipse cx={0} cy={-44} rx={40} ry={10} fill={c('#5c3524')} {...edge('#ff9d5c')} />
      {[0, 1].map((i) => {
        const bend = 10 * Math.sin(frame * 0.1 + i);
        return <path key={i} d={`M ${-12 + i * 24} -62 q ${bend} -18 0 -34 q ${-bend} -16 0 -30`} fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" opacity={0.4} />;
      })}
    </g>
  ),
  book: (c) => (
    <g transform="translate(0 -44) rotate(-6)">
      <path d="M 58 -50 L 70 -42 V 70 H -50 L -62 62 H 58 Z" fill={c('#f7efdf')} {...edge('#2b5aa8')} />
      <path d="M -62 -58 H 58 V 62 H -62 Z" fill={c('#3f7fd6')} {...edge('#2b5aa8', 7)} />
      <path d="M -36 -28 H 32 M -36 -6 H 14" stroke="#ffe08a" strokeWidth={10} strokeLinecap="round" />
    </g>
  ),
  money: (c) => (
    <g transform="translate(0 -24)">
      {[-16, 0, 16].map((r) => (
        <g key={r} transform={`rotate(${r} 0 50)`}>
          <rect x={-66} y={-40} width={132} height={66} rx={7} fill={c('#6cc77f')} {...edge('#2e7d4a')} />
          <circle cx={0} cy={-7} r={19} fill={c('#c9f2c4')} />
          <path d="M -54 -28 h 18 M 36 14 h 18" stroke={c('#2e7d4a')} strokeWidth={5} strokeLinecap="round" />
        </g>
      ))}
    </g>
  ),
  bag: (c) => (
    <g transform="translate(0 70)">
      <path d="M -30 -60 C -30 -104 30 -104 30 -60" fill="none" stroke={ink('#f2c14e')} strokeWidth={12} />
      <path d="M -62 -62 H 62 L 54 66 Q 0 78 -54 66 Z" fill={c('#f2c14e')} {...edge('#c98a1e', 7)} />
      <path d="M -26 -10 q 26 30 52 0" fill="none" stroke={c('#c4452e')} strokeWidth={9} strokeLinecap="round" />
    </g>
  ),
  cat: (c, frame) => {
    const g = '#8d93a8';
    const tail = `M 62 40 C 110 ${30 + Math.sin(frame * 0.14) * 16} 112 -20 92 -44`;
    return (
      <g transform="translate(0 -40)">
        <path d={tail} fill="none" stroke={ink(g)} strokeWidth={28} strokeLinecap="round" />
        <path d={tail} fill="none" stroke={c(g)} strokeWidth={16} strokeLinecap="round" />
        <ellipse cx={12} cy={26} rx={74} ry={46} fill={c(g)} {...edge(g, 7)} />
        <path d="M -84 -20 L -90 -72 L -56 -48 Q -36 -54 -16 -48 L 16 -72 L 12 -18 C 12 18 -84 18 -84 -20 Z" fill={c(lighter(g, 0.1))} {...edge(g, 7)} />
        {[-58, -14].map((x) => (
          <g key={x}>
            <circle cx={x} cy={-18} r={13} fill="#ffe26b" />
            <ellipse cx={x} cy={-18} rx={4} ry={10} fill="#191022" />
          </g>
        ))}
        <path d="M -42 -2 l 6 6 l 6 -6" fill="#ff8fa3" {...edge(g, 4)} />
      </g>
    );
  },
  fish: (c, frame) => (
    <g transform={`translate(0 -20) rotate(${Math.sin(frame * 0.5) * 8})`}>
      <path d="M 70 0 L 116 -34 L 108 0 L 116 34 Z" fill={c('#5aa7d8')} {...edge('#2c6f9e')} />
      <path d="M -92 0 C -60 -50 40 -46 78 0 C 40 46 -60 50 -92 0 Z" fill={c('#7cc4ea')} {...edge('#2c6f9e', 7)} />
      <circle cx={-56} cy={-10} r={12} fill="#fff" />
      <circle cx={-58} cy={-9} r={6} fill="#191022" />
      <path d="M -24 -22 q 12 22 0 44 M 6 -24 q 12 24 0 48 M 36 -18 q 10 18 0 36" fill="none" stroke={c('#4a94c4')} strokeWidth={6} />
    </g>
  ),
  sword: (c) => (
    <g transform="rotate(12)">
      <path d="M -13 -40 L -13 -236 L 0 -270 L 13 -236 L 13 -40 Z" fill={c('#dfe8f5')} {...edge('#7c8bab', 7)} />
      <path d="M 0 -240 V -50" stroke={c('#9fb0cc')} strokeWidth={5} />
      <rect x={-46} y={-42} width={92} height={20} rx={9} fill={c('#f2c14e')} {...edge('#c98a1e')} />
      <rect x={-10} y={-24} width={20} height={60} rx={8} fill={c('#7c4a2c')} {...edge('#7c4a2c')} />
    </g>
  ),
  gift: (c) => (
    <g transform="translate(0 -56)">
      <rect x={-62} y={-30} width={124} height={96} rx={8} fill={c('#b06bff')} {...edge('#7a3fd0', 7)} />
      <rect x={-72} y={-50} width={144} height={32} rx={8} fill={c('#c58dff')} {...edge('#7a3fd0', 7)} />
      <rect x={-12} y={-50} width={24} height={116} fill={c('#ffd45a')} />
      <path d="M 0 -52 C -50 -104 -62 -50 0 -52 C 62 -50 50 -104 0 -52" fill="none" stroke={c('#ffd45a')} strokeWidth={13} />
    </g>
  ),
};

type HeldProps = {item: Item; frame: number; light: Light; flip: -1 | 1};
export const HeldItem = ({item, frame, light, flip}: HeldProps): ReactNode =>
  item === 'none' ? null : <g transform={`scale(${flip} 1)`}>{DRAWINGS[item]((hex) => lit(hex, light), frame)}</g>;
