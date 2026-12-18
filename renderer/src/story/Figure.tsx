/* eslint-disable ts-patterns/no-magic-numbers -- рисунок тела: координаты кривых, длины рук, толщины линий — данные модели */
import {Clothes} from './clothes';
import {darker, ink, lighter, lit, mix} from './color';
import type {Light} from './color';
import {HairBack, Head, HEAD_Y} from './Head';
import {HeldItem} from './items';
import type {ArmState, FigureState, HandShape} from './motion';
import type {Build, Look} from './types';

type Pt = {x: number; y: number};
const BODY_W: Record<Build, number> = {slim: 0.88, normal: 1, big: 1.24};
const SHOULDER = {x: 104, y: -478};
const UPPER = 142;
const FORE = 132;
const SLEEVE = 52;
const SHORT_SLEEVE = 58;

// Локоть по двум длинам; из двух решений берётся то, где он ниже и дальше от тела
const elbowOf = (s: Pt, h: Pt, side: -1 | 1): Pt => {
  const [dx, dy] = [h.x - s.x, h.y - s.y];
  const len = Math.hypot(dx, dy) || 1;
  const d = Math.max(30, Math.min(UPPER + FORE - 2, len));
  const a = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d);
  const k = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
  const [ux, uy] = [dx / len, dy / len];
  const bend = (sign: number): Pt => ({x: s.x + ux * a - uy * k * sign, y: s.y + uy * a + ux * k * sign});
  const score = (p: Pt): number => p.y + p.x * side * 0.9;
  return score(bend(1)) > score(bend(-1)) ? bend(1) : bend(-1);
};
const between = (a: Pt, b: Pt, t: number): Pt => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});

// Пальцы: отрезки от ладони. x — вдоль предплечья, y — поперёк, большой палец сверху
const FINGERS: Record<HandShape, readonly (readonly [number, number, number, number])[]> = {
  relaxed: [[30, -13, 52, -14], [33, -4, 58, -3], [33, 6, 55, 8], [28, 14, 47, 18]],
  open: [[28, -15, 58, -28], [34, -6, 70, -9], [34, 5, 68, 10], [28, 14, 56, 27]],
  point: [[32, -11, 76, -14], [32, 0, 42, 1], [32, 8, 41, 9], [28, 15, 36, 17]],
  fist: [[31, -13, 38, -12], [33, -4, 41, -4], [33, 5, 41, 6], [30, 14, 37, 15]],
  hold: [[31, -14, 40, -10], [34, -5, 44, -1], [34, 5, 44, 8], [30, 14, 39, 17]],
};
const THUMBS: Record<HandShape, string> = {
  relaxed: 'M 10 -16 Q 22 -30 36 -27',
  open: 'M 8 -16 Q 14 -38 30 -48',
  point: 'M 12 -14 Q 24 -22 38 -12',
  fist: 'M 10 -16 Q 26 -26 36 -8',
  hold: 'M 10 -16 Q 24 -30 40 -24',
};

const Hand = ({shape, skin, flip}: {shape: HandShape; skin: string; flip: boolean}) => {
  const fingers = FINGERS[shape].map(([a, b, c, d]) => `M ${a} ${b} L ${c} ${d}`).join(' ');
  const line = ink(skin);
  return (
    <g transform={`scale(1 ${flip ? -1 : 1})`} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={fingers} stroke={line} strokeWidth={23} />
      <path d={THUMBS[shape]} stroke={line} strokeWidth={24} />
      <path d="M -6 -15 Q 18 -27 36 -18 Q 44 0 35 18 Q 16 26 -6 15 Z" fill={skin} stroke={line} strokeWidth={10} />
      <path d={fingers} stroke={skin} strokeWidth={13.5} />
      <path d="M -6 -13 Q 18 -23 34 -16 Q 40 0 33 16 Q 16 22 -6 13 Z" fill={skin} />
      <path d={THUMBS[shape]} stroke={lighter(skin, 0.12)} strokeWidth={14.5} />
      {shape === 'fist' && <path d="M 36 -8 L 40 -8 M 37 1 L 42 1 M 36 10 L 40 10" stroke={darker(skin, 0.45)} strokeWidth={3.5} />}
    </g>
  );
};

type ArmProps = {side: -1 | 1; arm: ArmState; look: Look; light: Light; width: number; s: FigureState; frame: number};
const Arm = ({side, arm, look, light, width, s, frame}: ArmProps) => {
  const skin = lit(look.skin, light);
  const cloth = lit(look.outfit === 'apron' ? look.accent : look.color, light);
  const bare = look.outfit === 'tee' || look.outfit === 'apron' || look.outfit === 'dress';
  const shoulder = {x: side * SHOULDER.x * width, y: SHOULDER.y};
  const reach = {x: arm.x * (Math.abs(arm.x) > 100 ? 0.5 + width * 0.5 : 1), y: arm.y};
  const elbow = elbowOf(shoulder, reach, side);
  const d = Math.hypot(reach.x - elbow.x, reach.y - elbow.y) || 1;
  const wrist = {x: elbow.x + ((reach.x - elbow.x) / d) * FORE, y: elbow.y + ((reach.y - elbow.y) / d) * FORE};
  const [p, q] = [between(shoulder, elbow, 0.62), between(elbow, wrist, 0.38)];
  const whole = `M ${shoulder.x} ${shoulder.y} L ${p.x} ${p.y} Q ${elbow.x} ${elbow.y} ${q.x} ${q.y} L ${wrist.x} ${wrist.y}`;
  const sleeveEnd = between(shoulder, elbow, 0.72);
  const sleeve = bare ? `M ${shoulder.x} ${shoulder.y} L ${sleeveEnd.x} ${sleeveEnd.y}` : whole;
  const wide = bare ? SHORT_SLEEVE : SLEEVE;
  const [cuffA, cuffB, cuffC] = [between(elbow, wrist, 0.84), between(elbow, wrist, 0.87), between(elbow, wrist, 0.97)];
  const angle = (Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) * 180) / Math.PI;
  const holds = s.item !== 'none' && s.itemSide === side;
  const line = {fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round'} as const;
  const cap = bare ? 'butt' : 'round';
  return (
    <g>
      {bare && <path d={whole} {...line} stroke={ink(skin)} strokeWidth={50} />}
      {bare && <path d={whole} {...line} stroke={skin} strokeWidth={38} />}
      <g transform={`translate(${wrist.x} ${wrist.y}) rotate(${angle})`}>
        {holds && <g transform={`translate(34 0) rotate(${-angle})`}><HeldItem item={s.item} frame={frame} light={light} flip={side} /></g>}
        <Hand shape={holds ? 'hold' : arm.hand} skin={skin} flip={side < 0} />
      </g>
      {bare && <circle cx={shoulder.x} cy={shoulder.y} r={wide / 2 + 6} fill={ink(cloth)} />}
      <path d={sleeve} {...line} strokeLinecap={cap} stroke={ink(cloth)} strokeWidth={wide + 12} />
      <path d={sleeve} {...line} strokeLinecap={cap} stroke={cloth} strokeWidth={wide} />
      {bare && <circle cx={shoulder.x} cy={shoulder.y} r={wide / 2} fill={cloth} />}
      {/* плечо сливается с корпусом: внутренний контур рукава закрашен */}
      {arm.y > -500 && <path d={`M ${side * 98 * width} -468 L ${shoulder.x - side * 8} ${shoulder.y + 4}`} {...line} stroke={cloth} strokeWidth={wide - 4} />}
      {/* светлая кромка рукава со стороны света */}
      <path d={sleeve} {...line} transform={`translate(${light.rimSide * 13} -9)`} stroke={lighter(cloth, 0.35)} strokeWidth={9} opacity={0.5} />
      {!bare && (
        <>
          <path d={`M ${cuffA.x} ${cuffA.y} L ${wrist.x} ${wrist.y}`} {...line} strokeLinecap="butt" stroke={ink(cloth)} strokeWidth={SLEEVE + 14} />
          <path d={`M ${cuffB.x} ${cuffB.y} L ${cuffC.x} ${cuffC.y}`} {...line} strokeLinecap="butt" stroke={look.outfit === 'suit' ? '#f4f1ee' : darker(cloth, 0.24)} strokeWidth={SLEEVE + 3} />
        </>
      )}
    </g>
  );
};

const torso = (w: number, hem: number, flare: number): string =>
  `M ${-56 * w} -534 C ${-100 * w} -526 ${-132 * w} -508 ${-136 * w} -458 C ${-130 * w} -380 ${-118 * w} -320 ${-112 * w - flare} ${hem}
   Q 0 ${hem + 26} ${112 * w + flare} ${hem} C ${118 * w} -320 ${130 * w} -380 ${136 * w} -458 C ${132 * w} -508 ${100 * w} -526 ${56 * w} -534 Q 0 -500 ${-56 * w} -534 Z`;

const Legs = ({look, light, step, hem}: {look: Look; light: Light; step: number | null; hem: number}) => {
  const skirt = look.outfit === 'dress';
  const cloth = lit(skirt ? look.skin : look.pants, light);
  const shoe = lit(look.accent, light);
  return (
    <>
      {[-1, 1].map((side) => {
        const phase = (step ?? 0) + (side > 0 ? Math.PI : 0);
        const swing = step === null ? 0 : Math.sin(phase);
        const lift = step === null ? 0 : Math.max(0, Math.cos(phase)) * 26;
        const foot = {x: side * 54 + swing * 46, y: -22 - lift};
        const d = `M ${side * 48} ${hem - 30} Q ${side * 56 + swing * 30} ${(hem + foot.y) / 2} ${foot.x} ${foot.y}`;
        return (
          <g key={side} fill="none">
            <path d={d} stroke={ink(cloth)} strokeWidth={skirt ? 44 : 78} />
            <path d={d} stroke={cloth} strokeWidth={skirt ? 32 : 66} />
            <path d={d} transform={`translate(${light.rimSide * 16} 0)`} stroke={lighter(cloth, 0.3)} strokeWidth={8} opacity={0.4} />
            <g transform={`translate(${foot.x + side * 8} ${foot.y})`} strokeLinecap="round">
              <path d="M -42 18 C -46 -14 -22 -26 0 -24 C 26 -24 48 -8 48 18 Z" fill={shoe} stroke={ink(shoe)} strokeWidth={6.5} strokeLinejoin="round" />
              <path d="M -43 17 H 49" stroke="#fbf6ef" strokeWidth={11} />
              <path d="M -43 24 H 49" stroke={ink(shoe)} strokeWidth={5} />
              <path d="M -16 -12 q 14 -8 28 0" stroke="#fbf6ef" strokeWidth={5} />
            </g>
          </g>
        );
      })}
    </>
  );
};

type FigureProps = {look: Look; s: FigureState; light: Light; frame: number; uid: string};
export const Figure = ({look, s, light, frame, uid}: FigureProps) => {
  const w = BODY_W[look.build];
  const color = lit(look.color, light);
  const accent = lit(look.accent, light);
  const base = look.outfit === 'apron' ? accent : color;
  const skin = lit(look.skin, light);
  const dress = look.outfit === 'dress';
  const hem = dress ? -132 : -196;
  const body = torso(w, hem, dress ? 46 : 0);
  const inFront = (a: ArmState): boolean => a.y < -500 && Math.abs(a.x) < 165;
  const arms = [{side: -1 as const, arm: s.left}, {side: 1 as const, arm: s.right}];
  const drawArm = ({side, arm}: {side: -1 | 1; arm: ArmState}) => <Arm key={side} side={side} arm={arm} look={look} light={light} width={w} s={s} frame={frame} />;
  const bob = s.step === null ? 0 : -Math.abs(Math.sin(s.step)) * 16;
  const stretch = 1 + s.squash;
  const headAt = `translate(${s.yaw * 14} ${HEAD_Y + s.breath * 2.5 - s.squash * 60}) rotate(${s.roll} 0 130)`;
  return (
    <g>
      <ellipse cx={0} cy={4} rx={150 * w} ry={22} fill="#0a0618" opacity={0.3} />
      <g transform={`scale(${2 - stretch} ${stretch})`}>
        <Legs look={look} light={light} step={s.step} hem={hem} />
        <g transform={`translate(0 ${bob}) rotate(${s.lean} 0 -200)`}>
          <defs>
            <clipPath id={`${uid}t`}><path d={body} /></clipPath>
            <linearGradient id={`${uid}c`} x1={light.rimSide > 0 ? '1' : '0'} y1="0" x2={light.rimSide > 0 ? '0' : '1'} y2="1">
              <stop offset="0%" stopColor={lighter(base, 0.22)} />
              <stop offset="50%" stopColor={base} />
              <stop offset="100%" stopColor={darker(base, 0.26)} />
            </linearGradient>
          </defs>
          <g transform={headAt}><HairBack look={look} yaw={s.yaw} light={light} /></g>
          {look.outfit === 'hoodie' && (
            <path d="M -104 -520 C -120 -600 120 -600 104 -520 C 70 -488 -70 -488 -104 -520 Z" fill={darker(color, 0.35)} stroke={ink(color)} strokeWidth={7} />
          )}
          <path d="M -42 -570 L -46 -520 Q 0 -488 46 -520 L 42 -570 Z" fill={darker(skin, 0.3)} stroke={ink(skin)} strokeWidth={6} />
          <g transform={`translate(0 -200) scale(${1 + s.breath * 0.006} ${1 + s.breath * 0.008}) translate(0 200)`}>
            <path d={body} fill={`url(#${uid}c)`} />
            <g clipPath={`url(#${uid}t)`}>
              <path d={body} transform={`translate(${light.rimSide * 40} -8)`} fill="none" stroke={darker(base, 0.5)} strokeWidth={56} opacity={0.26} />
              <ellipse cx={0} cy={-516} rx={108} ry={42} fill={darker(base, 0.7)} opacity={0.35} />
              <path d={body} transform={`translate(${light.rimSide * -8} 4)`} fill="none" stroke={mix(lighter(base, 0.5), light.rim, light.glow - 0.35)} strokeWidth={13} opacity={light.glow * 0.8} />
            </g>
            <path d={body} fill="none" stroke={ink(base)} strokeWidth={7} strokeLinejoin="round" />
            <Clothes look={look} w={w} color={color} accent={mix(accent, '#ffffff', 0.05)} skin={skin} hem={hem} />
          </g>
          {arms.filter(({arm}) => !inFront(arm)).map(drawArm)}
          <g transform={headAt}>
            <Head uid={uid} look={look} s={s} light={light} frame={frame} />
          </g>
          {arms.filter(({arm}) => inFront(arm)).map(drawArm)}
        </g>
      </g>
    </g>
  );
};
