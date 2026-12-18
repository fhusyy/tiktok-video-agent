/* eslint-disable ts-patterns/no-magic-numbers -- рисунок одежды: координаты кривых — данные модели */
import type {ReactNode} from 'react';
import {darker, ink, lighter} from './color';
import type {Look} from './types';

type ClothesProps = {look: Look; w: number; color: string; accent: string; skin: string; hem: number};

const FLOWERS = [[-70, -440], [10, -420], [72, -450], [-40, -356], [52, -346], [-86, -280], [0, -282], [84, -270], [-44, -214], [44, -208]] as const;
const PETALS = [0, 72, 144, 216, 288] as const;

const Hoodie = ({w, color, accent, hem}: ClothesProps) => {
  const line = ink(color);
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d={`M ${-78 * w} -262 L ${-58 * w} -334 Q 0 -350 ${58 * w} -334 L ${78 * w} -262 Q 0 -246 ${-78 * w} -262 Z`} fill={darker(color, 0.12)} stroke={line} strokeWidth={5} />
      <path d={`M ${-114 * w} ${hem - 26} Q 0 ${hem} ${114 * w} ${hem - 26}`} fill="none" stroke={darker(color, 0.4)} strokeWidth={5} />
      <path d="M -78 -532 C -70 -476 70 -476 78 -532 C 96 -512 70 -448 0 -446 C -70 -448 -96 -512 -78 -532 Z" fill={lighter(color, 0.12)} stroke={line} strokeWidth={6} />
      <path d="M -27 -458 L -31 -386 M 27 -458 L 31 -396" stroke={line} strokeWidth={13} />
      <path d="M -27 -458 L -31 -388 M 27 -458 L 31 -398" stroke={accent} strokeWidth={7} />
    </g>
  );
};

const Suit = ({color, accent, hem}: ClothesProps) => {
  const line = ink(color);
  return (
    <g strokeLinejoin="round" stroke={line} strokeWidth={5}>
      <path d="M -50 -536 L 0 -330 L 50 -536 Q 0 -500 -50 -536 Z" fill="#f6f2ee" />
      <path d="M -17 -506 L 17 -506 L 11 -480 L 24 -372 L 0 -340 L -24 -372 L -11 -480 Z" fill={accent} stroke={ink(accent)} />
      <path d="M -58 -536 L -86 -470 L -56 -452 L -66 -430 L -2 -318 L -34 -440 Z" fill={lighter(color, 0.1)} />
      <path d="M 58 -536 L 86 -470 L 56 -452 L 66 -430 L 2 -318 L 34 -440 Z" fill={lighter(color, 0.1)} />
      <path d={`M 0 -318 L 0 ${hem + 10}`} />
      <circle cx={14} cy={-282} r={5} fill={darker(color, 0.5)} />
      <path d="M 66 -396 l 34 -5" stroke="#f6f2ee" strokeWidth={9} strokeLinecap="round" />
    </g>
  );
};

const Dress = ({w, color, accent, skin}: ClothesProps) => (
  <>
    <path d="M -58 -536 C -44 -478 44 -478 58 -536 Q 0 -506 -58 -536 Z" fill={skin} stroke={ink(color)} strokeWidth={5} />
    {FLOWERS.map(([x, y]) => (
      <g key={`${x}${y}`} transform={`translate(${x * w} ${y})`} fill={accent}>
        {PETALS.map((r) => <ellipse key={r} cx={0} cy={-8} rx={5} ry={7.5} transform={`rotate(${r})`} />)}
        <circle r={4.5} fill="#ffd45a" />
      </g>
    ))}
    <path d={`M ${-118 * w} -318 Q 0 -294 ${118 * w} -318`} fill="none" stroke={darker(color, 0.45)} strokeWidth={10} />
  </>
);

const Apron = ({w, color, skin, hem}: ClothesProps) => {
  const line = ink(color);
  return (
    <g strokeLinejoin="round" stroke={line}>
      <path d="M -58 -536 C -44 -478 44 -478 58 -536 Q 0 -506 -58 -536 Z" fill={skin} strokeWidth={5} />
      <path d="M -60 -468 Q -70 -520 -48 -534 M 60 -468 Q 70 -520 48 -534" fill="none" strokeWidth={14} />
      <path d={`M -62 -470 L 62 -470 L ${92 * w} -340 L ${98 * w} ${hem + 2} Q 0 ${hem + 22} ${-98 * w} ${hem + 2} L ${-92 * w} -340 Z`} fill={color} strokeWidth={6} />
      <path d="M -44 -330 h 88 v 50 q -44 22 -88 0 Z" fill={lighter(color, 0.18)} strokeWidth={5} />
    </g>
  );
};

const Sweater = ({w, color, accent, hem}: ClothesProps) => (
  <>
    {[-420, -372].map((y, i) => (
      <path key={y} d={`M ${-128 * w} ${y} q ${21 * w} 24 ${43 * w} 0 t ${43 * w} 0 t ${43 * w} 0 t ${43 * w} 0 t ${43 * w} 0 t ${43 * w} 0`} fill="none" stroke={accent} strokeWidth={i ? 9 : 13} />
    ))}
    <path d={`M ${-114 * w} ${hem - 26} Q 0 ${hem} ${114 * w} ${hem - 26}`} fill="none" stroke={darker(color, 0.4)} strokeWidth={5} />
    <path d="M -60 -540 C -54 -490 54 -490 60 -540 L 54 -556 Q 0 -530 -54 -556 Z" fill={darker(color, 0.14)} stroke={ink(color)} strokeWidth={6} strokeLinejoin="round" />
  </>
);

const Tee = ({color, accent, skin}: ClothesProps) => (
  <g strokeLinejoin="round">
    <path d="M -54 -536 C -44 -486 44 -486 54 -536 Q 0 -506 -54 -536 Z" fill={skin} stroke={ink(color)} strokeWidth={5} />
    <path d="M 6 -430 L -26 -374 L -2 -374 L -12 -330 L 28 -388 L 4 -388 L 18 -430 Z" fill={accent} stroke={ink(accent)} strokeWidth={4.5} />
  </g>
);

const OUTFITS = {hoodie: Hoodie, suit: Suit, dress: Dress, apron: Apron, sweater: Sweater, tee: Tee} as const;

export const Clothes = (props: ClothesProps): ReactNode => {
  const Outfit = OUTFITS[props.look.outfit];
  return <Outfit {...props} />;
};
