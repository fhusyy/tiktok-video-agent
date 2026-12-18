/* eslint-disable ts-patterns/no-magic-numbers -- рисунок аксессуаров на голове: координаты и цвета — данные модели */
import type {ReactNode} from 'react';
import {darker, ink, lighter, mix} from './color';
import type {FigureState} from './motion';
import type {Look} from './types';

// Узлы нейросети над головой героя, который «стал ИИ»
const NODES = [[-136, -262], [-74, -322], [4, -286], [78, -334], [142, -266], [-22, -374]] as const;
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [5, 3], [2, 5]] as const;

const Neural = ({frame, frozen, yaw}: {frame: number; frozen: boolean; yaw: number}) => {
  const color = frozen ? '#8a90a8' : '#4ff0ff';
  const clock = frozen ? 0 : frame;
  const p = NODES.map(([x, y], i) => [x - yaw * 30 + Math.sin(clock * 0.06 + i * 2) * 5, y + Math.sin(clock * 0.08 + i) * 7] as const);
  return (
    <g>
      {LINKS.map(([a, b], i) => {
        const t = (clock * 0.035 + i * 0.37) % 1;
        const ends = {x1: p[a][0], y1: p[a][1], x2: p[b][0], y2: p[b][1]};
        return (
          <g key={i}>
            <line {...ends} stroke={color} strokeWidth={12} opacity={0.2} strokeLinecap="round" />
            <line {...ends} stroke={color} strokeWidth={4.5} opacity={0.85} />
            {!frozen && <circle cx={p[a][0] + (p[b][0] - p[a][0]) * t} cy={p[a][1] + (p[b][1] - p[a][1]) * t} r={6} fill="#fff" />}
          </g>
        );
      })}
      {p.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={27} fill={color} opacity={frozen ? 0.08 : 0.17 + 0.1 * Math.sin(clock * 0.15 + i * 1.7)} />
          <circle cx={x} cy={y} r={13.5} fill={mix(color, '#ffffff', 0.35)} stroke="#12314f" strokeWidth={5} />
        </g>
      ))}
    </g>
  );
};

const CURLERS = [[-104, -128, -40], [-46, -186, -16], [28, -192, 8], [96, -146, 34]] as const;

export const Extras = ({look, frame, s}: {look: Look; frame: number; s: FigureState}): ReactNode => {
  const px = s.yaw * 20;
  if (look.extra === 'neural') return <Neural frame={frame} frozen={s.frozen} yaw={s.yaw} />;
  if (look.extra === 'curlers') {
    return CURLERS.map(([x, y, r]) => (
      <g key={x} transform={`translate(${x + px} ${y}) rotate(${r})`}>
        <rect x={-34} y={-22} width={68} height={44} rx={20} fill="#ff8fb4" stroke={ink('#ff8fb4')} strokeWidth={6} />
        <path d="M -14 -18 V 18 M 2 -18 V 18 M 18 -18 V 18" stroke="#d95f8c" strokeWidth={4} />
        <path d="M -24 -12 H 20" stroke="#ffd3e2" strokeWidth={5} strokeLinecap="round" />
      </g>
    ));
  }
  const c = look.accent;
  if (look.extra === 'cap') {
    const b = px * 4;
    return (
      <g transform={`translate(${px} 0)`} stroke={ink(c)} strokeWidth={7} strokeLinejoin="round">
        <path d="M -150 -72 C -158 -190 -80 -226 0 -226 C 80 -226 158 -190 150 -72 C 90 -104 -90 -104 -150 -72 Z" fill={c} />
        <path d={`M ${-108 + b} -92 C ${-70 + b} -132 ${70 + b} -132 ${108 + b} -92 C ${120 + b} -70 ${96 + b} -58 ${b} -62 C ${-96 + b} -58 ${-120 + b} -70 ${-108 + b} -92 Z`} fill={darker(c, 0.3)} />
        <path d="M -104 -168 C -80 -198 -40 -208 -14 -210" fill="none" stroke={lighter(c, 0.5)} strokeWidth={9} strokeLinecap="round" opacity={0.7} />
      </g>
    );
  }
  if (look.extra === 'headphones') {
    const band = `M ${-150 + px * 0.3} 4 C -176 -232 176 -232 ${150 + px * 0.3} 4`;
    return (
      <g>
        <path d={band} fill="none" stroke={ink(c)} strokeWidth={34} />
        <path d={band} fill="none" stroke={c} strokeWidth={21} />
        {[-1, 1].filter((side) => side * s.yaw < 0.12).map((side) => <rect key={side} x={side * 150 - 26 - s.yaw * 46} y={-26} width={52} height={84} rx={24} fill={c} stroke={ink(c)} strokeWidth={7} />)}
      </g>
    );
  }
  if (look.extra === 'crown') {
    return (
      <path
        transform={`translate(${px} 0)`}
        d="M -96 -160 L -112 -252 L -54 -212 L 0 -276 L 54 -212 L 112 -252 L 96 -160 Q 0 -190 -96 -160 Z"
        fill="#ffcf3f"
        stroke={ink('#e08a1e')}
        strokeWidth={7}
        strokeLinejoin="round"
      />
    );
  }
  return null;
};

// Листья салата на голове: место, поворот, размер, цвет
const SALAD = [
  [-104, -136, -34, 1.05, '#5dbb4d'], [108, -138, 30, 1.05, '#5dbb4d'], [-44, -158, -8, 1.2, '#84d860'], [48, -160, 12, 1.2, '#6fcf5a'], [0, -196, 4, 0.95, '#9be573'],
] as const;

export const Wears = ({s}: {s: FigureState}): ReactNode => {
  if (s.wear === 'salad') {
    return (
      <g strokeLinejoin="round" strokeLinecap="round">
        {SALAD.map(([x, y, r, size, c]) => (
          <g key={`${x}${y}`} transform={`translate(${x} ${y}) rotate(${r}) scale(${size})`}>
            <path d="M 0 -58 C 20 -60 22 -46 34 -42 C 48 -34 40 -20 46 -8 C 52 8 36 14 34 26 C 26 42 12 34 0 46 C -12 34 -26 42 -34 26 C -36 14 -52 8 -46 -8 C -40 -20 -48 -34 -34 -42 C -22 -46 -20 -60 0 -58 Z" fill={c} stroke={ink('#4c9c3f')} strokeWidth={6} />
            <path d="M 0 -40 V 30 M 0 -14 L -20 -26 M 0 -14 L 20 -26 M 0 8 L -22 -2 M 0 8 L 22 -2" fill="none" stroke="#d3f5ae" strokeWidth={5} />
          </g>
        ))}
        <circle cx={-46} cy={-212} r={27} fill="#f0503c" stroke={ink('#f0503c')} strokeWidth={6} />
        <circle cx={-54} cy={-221} r={7} fill="#ffb7a3" />
        <g transform="translate(52 -206) rotate(14)">
          <ellipse rx={34} ry={25} fill="#dff5bb" stroke={ink('#5f9a3a')} strokeWidth={8} />
          <path d="M -12 -4 h 1 M 10 -6 h 1 M 0 8 h 1 M -16 8 h 1 M 16 6 h 1" stroke="#8cbf5c" strokeWidth={6} />
        </g>
      </g>
    );
  }
  if (s.wear === 'bandage') {
    return (
      <g>
        <path d="M -150 -70 C -80 -112 80 -120 152 -84 L 148 -36 C 80 -76 -80 -66 -148 -22 Z" fill="#fdf6ea" stroke={ink('#cfbfae')} strokeWidth={6} strokeLinejoin="round" />
        <path d="M -60 -92 L -40 -54 M 40 -100 L 24 -58" stroke="#d8c8b6" strokeWidth={5} />
        <circle cx={78} cy={-76} r={13} fill="#e8556a" opacity={0.75} />
      </g>
    );
  }
  return null;
};
