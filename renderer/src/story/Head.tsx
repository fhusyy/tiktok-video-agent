/* eslint-disable ts-patterns/no-magic-numbers -- рисунок головы: координаты кривых и толщины линий — данные модели */
import type {ReactNode} from 'react';
import {darker, ink, lighter, lit, mix} from './color';
import type {Light} from './color';
import {Extras, Wears} from './extras';
import {HAIR} from './hair';
import type {FigureState} from './motion';
import type {Look} from './types';

const RX = 142;
const RY = 156;

// Черты лица лежат на эллипсоиде: при повороте головы они едут по кривизне и сжимаются у дальнего края
type Spot = {x: number; y: number; sx: number; sy: number};
const onHead = (x: number, y: number, z: number, yaw: number, pitch: number): Spot => {
  const a = Math.asin(Math.max(-0.98, Math.min(0.98, x / RX)));
  const b = Math.asin(Math.max(-0.98, Math.min(0.98, y / RY)));
  return {
    x: (RX + z) * Math.sin(a + yaw) * (Math.abs(x) < 1 ? 0.9 : 1),
    y: (RY + z * 0.4) * Math.sin(b + pitch),
    sx: Math.max(0.3, Math.cos(a + yaw) / Math.cos(a)),
    sy: Math.max(0.5, Math.cos(b + pitch) / Math.cos(b)),
  };
};
const at = (s: Spot): string => `translate(${s.x} ${s.y}) scale(${s.sx} ${s.sy})`;

const JAW = {
  round: {cheek: 144, jaw: 108, chin: 148, width: 62},
  oval: {cheek: 138, jaw: 92, chin: 158, width: 44},
  square: {cheek: 142, jaw: 124, chin: 154, width: 78},
} as const;

const headPath = (look: Look, yaw: number): string => {
  const {cheek, jaw, chin, width} = JAW[look.face];
  const s = yaw * 34; // подбородок выезжает в сторону поворота, затылок — назад
  const k = yaw * 8;
  return `M ${-cheek + k} 0 C ${-cheek - k} -110 ${-96 - k} -168 ${-k} -168 C ${96 - k} -168 ${cheek - k} -110 ${cheek + k} 0
    C ${cheek + k} 52 ${jaw + s * 0.8 + 14} 98 ${jaw + s * 0.8 - 8} 112 C ${jaw + s * 0.8 - 40} 133 ${width + s} ${chin} ${s} ${chin}
    C ${-width + s} ${chin} ${-jaw + s * 0.8 + 40} 133 ${-jaw + s * 0.8 + 8} 112 C ${-jaw + s * 0.8 - 14} 98 ${-cheek + k} 52 ${-cheek + k} 0 Z`;
};

const Ear = ({side, yaw, skin}: {side: -1 | 1; yaw: number; skin: string}) => {
  const x = side * 141 * Math.cos(yaw) - yaw * 52;
  const squeeze = 1 - side * yaw * 0.5;
  return (
    <g transform={`translate(${x} 16) scale(${side * squeeze} 1)`}>
      <path d="M -10 -36 C 22 -52 44 -30 38 2 C 34 30 14 44 -8 34 Z" fill={skin} stroke={ink(skin)} strokeWidth={6} strokeLinejoin="round" />
      <path d="M 2 -18 C 18 -26 26 -12 20 4 C 17 14 10 18 4 16" fill="none" stroke={darker(skin, 0.4)} strokeWidth={5} strokeLinecap="round" />
    </g>
  );
};

const EYE_W = 37;
const EYE_H = 43;

type EyeProps = {uid: string; look: Look; s: FigureState; side: -1 | 1; skin: string; white: string};
const Eye = ({uid, look, s, side, skin, white}: EyeProps) => {
  const {face} = s;
  // Моргание сводит верхнее веко к нижнему
  const lowY = face.low * EYE_H;
  const upY = -face.lid * EYE_H;
  const lid = lowY + (upY - lowY) * s.eyes - (1 - s.eyes) * 3;
  const tilt = -face.slant * EYE_H * 0.7 * side;
  const id = `${uid}e${side}`;
  const k = 1.33;
  const upper = `C ${-EYE_W * 0.98} ${lid * k + tilt} ${EYE_W * 0.98} ${lid * k - tilt} ${EYE_W} 0`;
  const lower = `C ${EYE_W * 0.9} ${lowY * k} ${-EYE_W * 0.9} ${lowY * k} ${-EYE_W} 0`;
  const shape = `M ${-EYE_W} 0 ${upper} ${lower} Z`;
  const ix = s.gazeX * 15;
  const iy = s.gazeY * 14 + 3;
  const r = 24 * face.iris;
  const line = ink(skin);
  const lashes = side > 0 ? `M ${EYE_W - 3} -5 l 15 -13 M ${EYE_W - 9} -15 l 10 -15` : `M ${-EYE_W + 3} -5 l -15 -13 M ${-EYE_W + 9} -15 l -10 -15`;
  return (
    <>
      <clipPath id={id}><path d={shape} /></clipPath>
      <radialGradient id={`${id}i`} cx="50%" cy="78%" r="75%">
        <stop offset="0%" stopColor={lighter(look.eyes, 0.55)} />
        <stop offset="48%" stopColor={look.eyes} />
        <stop offset="100%" stopColor={darker(look.eyes, 0.65)} />
      </radialGradient>
      {/* мягкая глазница */}
      <ellipse cx={0} cy={-4} rx={EYE_W + 11} ry={EYE_H + 8} fill={darker(skin, 0.5)} opacity={0.13} />
      <path d={shape} fill={white} />
      <g clipPath={`url(#${id})`}>
        <circle cx={ix} cy={iy} r={r + 2} fill={darker(look.eyes, 0.8)} />
        <circle cx={ix} cy={iy} r={r - 1.5} fill={`url(#${id}i)`} />
        {s.frozen ? (
          <>
            <circle cx={ix} cy={iy} r={r * 0.56} fill="none" stroke="#0b1030" strokeWidth={9} />
            <path d={`M ${ix} ${iy - r * 0.56} A ${r * 0.56} ${r * 0.56} 0 0 1 ${ix + r * 0.56} ${iy}`} fill="none" stroke="#ffffff" strokeWidth={6} strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx={ix} cy={iy} r={r * 0.5} fill="#120a22" />
            <circle cx={ix - r * 0.36} cy={iy - r * 0.42} r={r * 0.3} fill="#fff" />
            <circle cx={ix + r * 0.4} cy={iy + r * 0.4} r={r * 0.14} fill="#fff" opacity={0.85} />
          </>
        )}
        {/* тень верхнего века на белке */}
        <path d={`M ${-EYE_W} 0 ${upper}`} fill="none" stroke="#3a2a6b" strokeWidth={22} opacity={0.26} />
      </g>
      <path d={`M ${EYE_W} 0 ${lower}`} fill="none" stroke={line} strokeWidth={3.2} strokeLinecap="round" opacity={0.75} />
      <path d={`M ${-EYE_W - 1} 1 ${upper}`} fill="none" stroke={line} strokeWidth={look.feminine ? 9.5 : 7.5} strokeLinecap="round" />
      {look.feminine && <path d={lashes} stroke={line} strokeWidth={5.5} strokeLinecap="round" fill="none" />}
      {/* складка века */}
      <path d={`M ${-EYE_W + 8} ${lid - 13} Q 0 ${lid * 1.02 - 21} ${EYE_W - 8} ${lid - 13}`} fill="none" stroke={darker(skin, 0.45)} strokeWidth={3} strokeLinecap="round" opacity={0.55} />
      {look.old && (
        <path d={`M ${-EYE_W + 10} ${lowY + 13} Q 0 ${lowY + 22} ${EYE_W - 10} ${lowY + 13}`} fill="none" stroke={darker(skin, 0.4)} strokeWidth={3.5} strokeLinecap="round" opacity={0.7} />
      )}
    </>
  );
};

const Brow = ({s, side, color, thick}: {s: FigureState; side: -1 | 1; color: string; thick: number}) => {
  const {face} = s;
  const arc = 13 * face.browArc;
  const y = face.browY - s.talk * 5;
  const raise = face.skew * side * -9; // ухмылка поднимает одну бровь
  return (
    <g transform={`translate(0 ${y + raise}) rotate(${-face.browTilt * side})`}>
      <path
        d={`M ${-36 * side} 5 C ${-20 * side} ${-arc - thick * 0.6} ${14 * side} ${-arc - thick * 0.7} ${38 * side} 3
          C ${16 * side} ${-arc + thick * 0.5} ${-14 * side} ${-arc + thick * 0.9} ${-34 * side} ${6 + thick * 0.8} Z`}
        fill={color}
        stroke={ink(color)}
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
    </g>
  );
};

const LIPS = '#b23a55';
const CURVE = 1.33;

const Mouth = ({uid, look, s, skin}: {uid: string; look: Look; s: FigureState; skin: string}) => {
  const {face} = s;
  const open = Math.min(1.15, Math.max(face.open * (s.talk > 0.05 ? 0.45 : 1), s.talk * (0.5 + s.round * 0.4)));
  const w = 47 * face.width * (1 - Math.min(0.42, s.talk * s.round * 0.62));
  const corner = -face.smile * 13;
  const left = corner - face.skew * 7;
  const right = corner - face.skew * 9;
  const upper = face.smile * 8 - open * 10;
  const lower = upper + open * 58;
  const line = look.feminine ? LIPS : ink(skin);
  const id = `${uid}m`;
  if (open < 0.07) {
    const mid = face.smile * 11 + 5;
    return (
      <>
        <path d={`M ${-w} ${corner + face.skew * 5} C ${-w * 0.5} ${mid} ${w * 0.5} ${mid} ${w} ${right}`} fill="none" stroke={line} strokeWidth={look.feminine ? 9 : 7} strokeLinecap="round" />
        <path d={`M ${-w * 0.26} ${mid + 17} Q 0 ${mid + 22} ${w * 0.26} ${mid + 17}`} fill="none" stroke={darker(skin, 0.4)} strokeWidth={4} strokeLinecap="round" opacity={0.5} />
      </>
    );
  }
  const shape = `M ${-w} ${left} C ${-w * 0.62} ${upper * CURVE - left * 0.33} ${w * 0.62} ${upper * CURVE - right * 0.33} ${w} ${right}
    C ${w * 0.86} ${lower * CURVE - right * 0.33} ${-w * 0.86} ${lower * CURVE - left * 0.33} ${-w} ${left} Z`;
  return (
    <>
      <clipPath id={id}><path d={shape} /></clipPath>
      <path d={shape} fill="#4a1030" />
      <g clipPath={`url(#${id})`}>
        <ellipse cx={0} cy={lower + 6} rx={w * 0.66} ry={14 + open * 13} fill="#ef6a7d" />
        <ellipse cx={0} cy={lower + 1} rx={w * 0.36} ry={5 + open * 5} fill="#ff93a0" opacity={0.8} />
        <path d={`M ${-w} ${left - 30} L ${w} ${right - 30} L ${w} ${right + 2} Q 0 ${2 * (upper + 11 + open * 9) - corner} ${-w} ${left + 2} Z`} fill="#fffaf2" />
      </g>
      <path d={shape} fill="none" stroke={line} strokeWidth={look.feminine ? 8 : 6.5} strokeLinejoin="round" />
      {face.smile > 0.5 && (
        <path d={`M ${-w - 9} ${left - 9} q -8 7 -5 17 M ${w + 9} ${right - 9} q 8 7 5 17`} fill="none" stroke={darker(skin, 0.42)} strokeWidth={4.5} strokeLinecap="round" opacity={0.7} />
      )}
    </>
  );
};

const Beard = ({look, yaw, color}: {look: Look; yaw: number; color: string}) => {
  if (look.beard === 'none' || look.beard === 'mustache') return null;
  const s = yaw * 41;
  if (look.beard === 'stubble') {
    return (
      <path
        d={`M -150 40 C -120 60 -96 62 ${-70 + s} 70 C ${-40 + s} 44 ${40 + s} 44 ${70 + s} 70 C 96 62 120 60 150 40 L 150 190 L -150 190 Z`}
        fill={darker(color, 0.2)}
        opacity={0.17}
      />
    );
  }
  return (
    <path
      d={`M -170 -6 C -134 34 -110 62 ${-74 + s} 66 C ${-44 + s} 50 ${44 + s} 50 ${74 + s} 66 C 110 62 134 34 170 -6 L 170 200 L -170 200 Z`}
      fill={color}
      stroke={ink(color)}
      strokeWidth={5}
    />
  );
};

const Tears = ({eyes, frame, amount}: {eyes: readonly Spot[]; frame: number; amount: number}): ReactNode =>
  eyes.map((e, i) => {
    const t = (frame * 0.03 + i * 0.5) % 1;
    return (
      <g key={i} opacity={amount}>
        <path d={`M ${e.x - 13} 44 C ${e.x - 18} 80 ${e.x - 10} 110 ${e.x - 14} 128 C ${e.x - 12} 146 ${e.x + 10} 146 ${e.x + 12} 128 C ${e.x + 16} 100 ${e.x + 10} 78 ${e.x + 13} 44 Z`} fill="#8fd8ff" opacity={0.75} />
        <path
          d="M 0 -18 C 14 2 14 18 0 20 C -14 18 -14 2 0 -18 Z"
          transform={`translate(${e.x + (i ? 20 : -20)} ${60 + t * 130}) scale(${1 - t * 0.4})`}
          fill="#b7e8ff"
          stroke="#3d86c6"
          strokeWidth={4}
        />
      </g>
    );
  });

export const HEAD_Y = -668;

// Волосы за спиной рисуются раньше тела: иначе длинные пряди ложатся на грудь, как борода
export const HairBack = ({look, yaw, light}: {look: Look; yaw: number; light: Light}) => {
  const {back} = HAIR[look.hair];
  const hair = lit(look.hairColor, light);
  return back ? <path d={back} transform={`translate(${-yaw * 18} 0)`} fill={darker(hair, 0.24)} stroke={ink(hair)} strokeWidth={7} strokeLinejoin="round" /> : null;
};

type HeadProps = {uid: string; look: Look; s: FigureState; light: Light; frame: number};
export const Head = ({uid, look, s, light, frame}: HeadProps) => {
  const skin = lit(look.skin, light);
  const hair = lit(look.hairColor, light);
  const white = mix('#ffffff', light.ambient, light.amount * 0.32);
  const {yaw, pitch, face} = s;
  const style = HAIR[look.hair];
  const outline = headPath(look, yaw);
  const shift = yaw * 20;
  const spot = (x: number, y: number, z: number): Spot => onHead(x, y, z, yaw, pitch);
  const [eyeL, eyeR, nose] = [spot(-55, 10, 0), spot(55, 10, 0), spot(0, 48, 26)];
  const far = yaw > 0 ? 1 : -1; // дальняя от зрителя сторона прячется за голову
  const cut = `${uid}h`;
  const browColor = mix(hair, '#2a1430', look.old ? 0.1 : 0.35);
  const browThick = look.feminine ? 8 : 13;
  return (
    <g>
      <defs>
        <clipPath id={cut}><path d={outline} /></clipPath>
        <linearGradient id={`${uid}s`} x1={light.rimSide > 0 ? '1' : '0'} y1="0" x2={light.rimSide > 0 ? '0.1' : '0.9'} y2="1">
          <stop offset="0%" stopColor={lighter(skin, 0.28)} />
          <stop offset="55%" stopColor={skin} />
          <stop offset="100%" stopColor={darker(skin, 0.2)} />
        </linearGradient>
        <radialGradient id={`${uid}b`}>
          <stop offset="0%" stopColor="#ff5a6e" stopOpacity={0.62} />
          <stop offset="100%" stopColor="#ff5a6e" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`${uid}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lighter(hair, 0.24)} />
          <stop offset="60%" stopColor={hair} />
          <stop offset="100%" stopColor={darker(hair, 0.3)} />
        </linearGradient>
      </defs>
      <Ear side={far} yaw={yaw} skin={skin} />
      <path d={outline} fill={`url(#${uid}s)`} />
      <g clipPath={`url(#${cut})`}>
        {/* тень со стороны, противоположной свету, и тень от чёлки */}
        <path d={outline} transform={`translate(${light.rimSide * 46} -16)`} fill="none" stroke={darker(skin, 0.3)} strokeWidth={64} opacity={0.34} />
        {style.front && <path d={style.front} transform={`translate(${shift} 24)`} fill={darker(skin, 0.5)} opacity={0.32} />}
        {[-88, 88].map((x) => <g key={x} transform={at(spot(x, 66, 0))}><circle r={42} fill={`url(#${uid}b)`} opacity={face.blush} /></g>)}
        <Beard look={look} yaw={yaw} color={hair} />
        {/* контровой свет по краю */}
        <path d={outline} transform={`translate(${light.rimSide * -9} 3)`} fill="none" stroke={light.rim} strokeWidth={16} opacity={light.glow} />
      </g>
      <path d={outline} fill="none" stroke={ink(skin)} strokeWidth={7} strokeLinejoin="round" />
      <Ear side={far === 1 ? -1 : 1} yaw={yaw} skin={skin} />

      <g transform={at(eyeL)}><Eye uid={uid} look={look} s={s} side={-1} skin={skin} white={white} /></g>
      <g transform={at(eyeR)}><Eye uid={uid} look={look} s={s} side={1} skin={skin} white={white} /></g>
      {look.old && (
        <path d={`M ${-46 + shift * 2} -100 q 46 -12 92 0 M ${-34 + shift * 2} -120 q 34 -8 68 0`} fill="none" stroke={darker(skin, 0.4)} strokeWidth={4} strokeLinecap="round" opacity={0.6} />
      )}
      <g transform={at(nose)}>
        <path d="M -17 8 C -24 -8 -10 -22 2 -21 C 18 -20 25 -4 17 9 C 9 18 -10 18 -17 8 Z" fill={mix(skin, '#ff6a5e', 0.2)} />
        <path d="M -15 10 C -6 20 10 20 18 8" fill="none" stroke={ink(skin)} strokeWidth={5.5} strokeLinecap="round" />
        <ellipse cx={light.rimSide * 5} cy={-10} rx={7} ry={5} fill={lighter(skin, 0.75)} opacity={0.85} />
      </g>
      <g transform={at(spot(0, 96, 4))}><Mouth uid={uid} look={look} s={s} skin={look.beard === 'beard' ? mix(skin, hair, 0.5) : skin} /></g>
      {look.beard === 'mustache' && (
        <g transform={at(spot(0, 74, 14))}>
          <path d="M 0 -8 C -20 -20 -62 -10 -70 18 C -46 12 -20 18 0 8 C 20 18 46 12 70 18 C 62 -10 20 -20 0 -8 Z" fill={hair} stroke={ink(hair)} strokeWidth={5} strokeLinejoin="round" />
        </g>
      )}

      {style.front && (
        <g transform={`translate(${shift} 0)`}>
          <path d={style.front} fill={`url(#${uid}g)`} stroke={ink(hair)} strokeWidth={7} strokeLinejoin="round" />
          <path d={style.strands} fill="none" stroke={darker(hair, 0.42)} strokeWidth={5} strokeLinecap="round" opacity={0.75} />
          <path d={style.shine} fill="none" stroke={mix(lighter(hair, 0.6), light.rim, 0.35)} strokeWidth={10} strokeLinecap="round" opacity={0.62} />
        </g>
      )}
      <g transform={at(spot(-56, -58, 3))}><Brow s={s} side={-1} color={browColor} thick={browThick} /></g>
      <g transform={at(spot(56, -58, 3))}><Brow s={s} side={1} color={browColor} thick={browThick} /></g>

      {look.glasses && (
        <g fill="none" stroke="#2a2038" strokeWidth={8}>
          {[eyeL, eyeR].map((e, i) => (
            <g key={i} transform={at(e)}>
              <rect x={-50} y={-50} width={100} height={98} rx={38} fill="#bfe6ff" fillOpacity={0.16} />
              <path d="M -26 -30 L -6 -30" stroke="#fff" strokeWidth={7} strokeLinecap="round" opacity={0.75} />
            </g>
          ))}
          <path d={`M ${eyeL.x + 48 * eyeL.sx} 6 Q ${nose.x} -8 ${eyeR.x - 48 * eyeR.sx} 6`} />
        </g>
      )}
      {face.tears > 0.05 && <Tears eyes={[eyeL, eyeR]} frame={frame} amount={face.tears} />}
      {face.sweat > 0.05 && (
        <path
          d="M 0 -20 C 15 2 15 18 0 21 C -15 18 -15 2 0 -20 Z"
          transform={`translate(${(yaw > 0 ? -1 : 1) * 112} ${-70 + ((frame * 1.4) % 60)})`}
          fill="#b7e8ff"
          stroke="#3d86c6"
          strokeWidth={4.5}
          opacity={face.sweat}
        />
      )}
      {s.wear === 'soot' && (
        <g fill="#1e1826" opacity={0.5} clipPath={`url(#${cut})`}>
          <ellipse cx={-84} cy={58} rx={44} ry={26} transform="rotate(-20 -84 58)" />
          <ellipse cx={70} cy={-70} rx={52} ry={24} transform="rotate(16 70 -70)" />
          <ellipse cx={40} cy={122} rx={40} ry={18} />
        </g>
      )}
      <Wears s={s} />
      <Extras look={look} frame={frame} s={s} />
    </g>
  );
};
