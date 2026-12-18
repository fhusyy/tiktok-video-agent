/* eslint-disable ts-patterns/no-magic-numbers -- городские декорации: координаты и цвета — данные рисунка */
import {hash} from '../../layout';
import {darker, ink, lighter} from '../color';
import {FONT} from '../font';
import {Box, City, FLOOR_Y, Glow, lights, Pendant, Planks, Plant, Room, Window} from './kit';
import type {SetDef} from './kit';

const Cloud = ({x, y, s}: {x: number; y: number; s: number}) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M -110 20 C -150 20 -150 -34 -108 -34 C -100 -80 -30 -88 -12 -50 C 20 -82 80 -60 78 -22 C 124 -24 124 20 88 20 Z" fill="#fff" opacity={0.8} />
);

const LampPost = ({x, uid, on}: {x: number; uid: string; on: boolean}) => (
  <g>
    {on && <Glow id={`${uid}lp${x}`} x={x + 92} y={560} r={380} c="#ffd98a" o={0.6} />}
    <path d={`M ${x} 1240 V 560 C ${x} 500 ${x + 92} 490 ${x + 92} 540`} fill="none" stroke={ink('#3c4468')} strokeWidth={32} strokeLinecap="round" />
    <path d={`M ${x} 1240 V 560 C ${x} 500 ${x + 92} 490 ${x + 92} 540`} fill="none" stroke="#4d5780" strokeWidth={19} strokeLinecap="round" />
    <path d={`M ${x + 46} 566 C ${x + 50} 520 ${x + 134} 520 ${x + 138} 566 Z`} fill="#4d5780" stroke={ink('#3c4468')} strokeWidth={7} strokeLinejoin="round" />
    <ellipse cx={x + 92} cy={568} rx={38} ry={14} fill={on ? '#fff3c4' : '#cfdbe8'} />
  </g>
);

const HOUSE = {day: '#e39a6c', evening: '#a8607a', night: '#4a4684'} as const;
const HOUSE_FAR = {day: '#6fb3b0', evening: '#6a5a9a', night: '#3a5a86'} as const;

export const street: SetDef = {
  light: lights(1, '#ffd08a'),
  Back: ({time, frame, uid, far}) => {
    const dark = time !== 'day';
    const house = HOUSE[time];
    const house2 = HOUSE_FAR[time];
    const unlit = dark ? '#2f3566' : '#cdf0f7';
    const walk = time === 'night' ? '#4c4a78' : '#b7a6a4';
    return (
      <>
        <g transform={far(0.3)}><City uid={uid} time={time} x={-700} y={-400} w={2500} h={1640} unit={1150} seed={21} frame={frame} /></g>
        {time === 'day' && <g transform={far(0.22)}><Cloud x={200 + frame * 0.25} y={230} s={1} /><Cloud x={760 + frame * 0.16} y={360} s={0.7} /></g>}
        <g transform={far(0.06)}>
          {[{x: -420, w: 500, y: 330, c: house}, {x: 800, w: 620, y: 240, c: house2}].map((b) => (
            <g key={b.x}>
              <Box x={b.x} y={b.y} w={b.w} h={FLOOR_Y - b.y + 10} c={b.c} r={6} />
              <Box x={b.x - 16} y={b.y - 20} w={b.w + 32} h={34} c={lighter(b.c, 0.2)} />
              {Array.from({length: 9}, (_, i) => {
                const on = dark && hash(i + b.x) > 0.35;
                return (
                  <Box key={i} x={b.x + 46 + (i % 3) * 146} y={b.y + 60 + Math.floor(i / 3) * 190} w={94} h={122} c={on ? '#ffd884' : unlit} r={8}>
                    <path d="M 47 4 V 118 M 4 52 H 90" stroke={ink(b.c)} strokeWidth={6} />
                  </Box>
                );
              })}
            </g>
          ))}
          {/* витрина */}
          <Box x={860} y={930} w={360} h={290} c={dark ? '#ffcf7a' : '#bfe9ee'} r={8} />
          <path d="M 836 900 H 1244 L 1270 980 H 810 Z" fill="#fbf3ea" stroke={ink('#d6453d')} strokeWidth={7} strokeLinejoin="round" />
          {[0, 1, 2, 3].map((i) => <path key={i} d={`M ${862 + i * 102} 902 h 50 l 4 76 h -58 Z`} fill="#e8556a" />)}
        </g>
        <rect x={-460} y={FLOOR_Y} width={2000} height={1000} fill={walk} />
        <path d={`M -460 ${FLOOR_Y} H 1540`} stroke={ink(walk)} strokeWidth={7} />
        {Array.from({length: 12}, (_, i) => <line key={i} x1={540 + (i - 5.5) * 190} y1={FLOOR_Y} x2={540 + (i - 5.5) * 360} y2={1480} stroke={darker(walk, 0.35)} strokeWidth={5} opacity={0.6} />)}
        <path d="M -460 1330 H 1540" stroke={darker(walk, 0.35)} strokeWidth={5} opacity={0.6} />
        <rect x={-460} y={1480} width={2000} height={34} fill={lighter(walk, 0.3)} stroke={ink(walk)} strokeWidth={6} />
        <rect x={-460} y={1514} width={2000} height={900} fill={dark ? '#25234a' : '#5f6378'} />
        <path d="M -400 1660 H 1500" stroke="#fff6df" strokeWidth={16} strokeDasharray="130 90" opacity={0.7} />
        <LampPost x={150} uid={uid} on={dark} />
        <Plant x={760} y={1250} s={0.8} frame={frame} />
      </>
    );
  },
};

const GOODS = ['#e8556a', '#f2c14e', '#3fa7a0', '#7b6be0', '#ef8d63', '#59b36a', '#4a8fe0', '#ff9fb4'] as const;
const Product = ({x, y, i}: {x: number; y: number; i: number}) => {
  const c = GOODS[Math.floor(hash(i * 3.3) * GOODS.length)];
  const kind = Math.floor(hash(i * 7.7) * 3);
  const h = 70 + hash(i * 1.7) * 44;
  if (kind === 0) {
    return (
      <g stroke={ink(c)} strokeWidth={5} strokeLinejoin="round">
        <path d={`M ${x + 8} ${y} V ${y - h * 0.62} C ${x + 8} ${y - h * 0.8} ${x + 18} ${y - h * 0.8} ${x + 18} ${y - h} H ${x + 34} C ${x + 34} ${y - h * 0.8} ${x + 44} ${y - h * 0.8} ${x + 44} ${y - h * 0.62} V ${y} Z`} fill={c} />
        <rect x={x + 10} y={y - h * 0.5} width={32} height={h * 0.28} fill="#fff6df" stroke="none" />
      </g>
    );
  }
  if (kind === 1) return <Box x={x} y={y - h * 0.8} w={52} h={h * 0.8} c={c} r={4} line={5}><rect x={9} y={14} width={34} height={20} rx={4} fill="#fff6df" /></Box>;
  return <Box x={x + 2} y={y - 62} w={48} h={62} c={c} r={14} line={5}><rect x={5} y={20} width={38} height={22} fill="#fff6df" /></Box>;
};

export const shop: SetDef = {
  light: lights(-1, '#fff1c9'),
  Back: ({frame, uid, far}) => (
    <>
      <Room uid={uid} top="#ffe9c9" bottom="#ffd9a8" floor="#b98a6c">
        {[0, 1, 2, 3].map((r) => {
          const y = 470 + r * 190;
          return (
            <g key={r} transform={far(0.05)}>
              <rect x={-460} y={y - 170} width={2000} height={172} fill={r % 2 ? '#c99a6a' : '#c19060'} />
              <rect x={-460} y={y - 170} width={2000} height={40} fill="#5a3a3a" opacity={0.28} />
              {Array.from({length: 30}, (_, i) => <Product key={i} x={-440 + i * 64} y={y - 4} i={r * 50 + i} />)}
              <Box x={-470} y={y} w={2020} h={24} c="#a06a42" r={4} />
              {Array.from({length: 10}, (_, i) => (
                <g key={i}>
                  <rect x={-400 + i * 196} y={y + 2} width={70} height={30} rx={4} fill="#fffaf0" stroke={ink('#d6453d')} strokeWidth={4} />
                  <path d={`M ${-388 + i * 196} ${y + 17} h 46`} stroke="#d6453d" strokeWidth={7} strokeLinecap="round" />
                </g>
              ))}
            </g>
          );
        })}
      </Room>
      <Planks color="#b98a6c" />
      {[200, 860].map((x) => (
        <g key={x}>
          <Glow id={`${uid}t${x}`} x={x} y={180} r={420} c="#fffbe6" o={0.55} />
          <Box x={x - 170} y={150} w={340} h={34} c="#fffbe6" r={14} />
        </g>
      ))}
      <g transform={`rotate(${Math.sin(frame * 0.05) * 1.4} 540 60)`}>
        <path d="M 400 40 V 230 M 680 40 V 230" stroke="#4a2f3a" strokeWidth={6} />
        <Box x={360} y={226} w={360} h={92} c="#e8556a" r={16}>
          <text x={180} y={65} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={54} fill="#fff">ПРОДУКТЫ</text>
        </Box>
      </g>
    </>
  ),
  Front: () => (
    <>
      <Box x={560} y={1010} w={900} h={40} c="#f5e7d3" r={8} />
      <Box x={580} y={1050} w={880} h={330} c="#3fa7a0" r={8}>
        {Array.from({length: 8}, (_, i) => <path key={i} d={`M ${50 + i * 110} 20 V 310`} stroke={darker('#3fa7a0', 0.35)} strokeWidth={6} opacity={0.6} />)}
        <rect x={60} y={120} width={300} height={96} rx={16} fill="#fff6df" stroke={ink('#3fa7a0')} strokeWidth={6} />
        <text x={210} y={187} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={58} fill="#1d4a5c">КАССА</text>
      </Box>
      <Box x={620} y={900} w={190} h={112} c="#4d5780" r={12}>
        <rect x={20} y={18} width={150} height={40} rx={6} fill="#b9ffcf" />
        {[0, 1, 2, 3].map((i) => <rect key={i} x={24 + i * 38} y={70} width={28} height={22} rx={5} fill="#cfdbe8" />)}
      </Box>
    </>
  ),
};

const BRICKS = Array.from({length: 90}, (_, i) => i);

export const cafe: SetDef = {
  light: lights(1, '#ffb36b'),
  Back: ({time, frame, uid, far}) => {
    const night = time === 'night';
    const wall = night ? '#7a3f5c' : '#c96a56';
    return (
      <>
        <Room uid={uid} top={darker(wall, 0.35)} bottom={wall} floor="#6a4256">
          {BRICKS.map((i) => {
            const row = Math.floor(i / 10);
            return hash(i * 5.1) > 0.45 ? <rect key={i} x={-440 + (i % 10) * 200 + (row % 2) * 100} y={240 + row * 104} width={150} height={56} rx={8} fill={lighter(wall, 0.14)} opacity={0.5} /> : null;
          })}
          <Window uid={uid} time={time} x={300} y={360} w={480} h={480} seed={33} frame={frame} frameColor="#5a3440" shift={far(0.14)} />
          <g transform="rotate(2 1000 560)">
            <Box x={900} y={400} w={240} h={330} c="#2c3b3a" r={10}>
              <path d="M 40 60 H 200 M 40 120 H 160 M 40 160 H 184 M 40 200 H 140 M 40 240 H 176 M 40 280 H 120" stroke="#fff6df" strokeWidth={9} strokeLinecap="round" opacity={0.8} />
            </Box>
          </g>
        </Room>
        <Planks color="#6a4256" />
        {/* гирлянда с тёплыми лампами */}
        <path d="M -400 190 Q -60 360 240 220 T 860 220 T 1500 200" fill="none" stroke="#2a1830" strokeWidth={6} />
        {Array.from({length: 15}, (_, i) => {
          const x = -340 + i * 122;
          const y = 258 + Math.cos(i * 1.24 + 2) * 44;
          return (
            <g key={i}>
              <Glow id={`${uid}b${i}`} x={x} y={y + 16} r={100} c="#ffd98a" o={0.55 + 0.15 * Math.sin(frame * 0.07 + i)} />
              <path d={`M ${x - 13} ${y} h 26 l 5 20 a 18 18 0 1 1 -36 0 Z`} fill="#fff3c4" stroke={ink('#e0972a')} strokeWidth={5} />
            </g>
          );
        })}
        <Plant x={60} y={1250} s={1.05} frame={frame} />
      </>
    );
  },
  Front: ({frame}) => (
    <>
      <path d="M 140 1090 H 940 L 1010 1420 C 900 1456 840 1400 760 1440 C 680 1400 620 1456 540 1430 C 460 1456 400 1400 320 1440 C 240 1400 180 1456 70 1420 Z" fill="#fbf3ea" stroke={ink('#c9a0a0')} strokeWidth={7} strokeLinejoin="round" />
      <path d="M 250 1110 L 200 1410 M 420 1110 L 400 1420 M 660 1110 L 680 1420 M 830 1110 L 880 1410" stroke="#d9bdb8" strokeWidth={9} opacity={0.7} />
      <ellipse cx={540} cy={1090} rx={404} ry={54} fill="#fffaf2" stroke={ink('#c9a0a0')} strokeWidth={7} />
      {[300, 780].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={1088} rx={92} ry={25} fill="#dff1ee" stroke={ink('#8fb0b0')} strokeWidth={6} />
          <path d={`M ${x - 56} 1080 C ${x - 60} 1040 ${x + 60} 1036 ${x + 56} 1080 Z`} fill="#6fcf5a" stroke={ink('#4c9c3f')} strokeWidth={6} />
          <circle cx={x - 16} cy={1056} r={13} fill="#f0503c" stroke={ink('#f0503c')} strokeWidth={4} />
        </g>
      ))}
      <Box x={522} y={1010} w={36} h={76} c="#ffe3c2" r={8} />
      <path d={`M 540 ${964 + Math.sin(frame * 0.4) * 4} C 560 990 556 1008 540 1010 C 524 1008 520 990 540 ${964 + Math.sin(frame * 0.4) * 4} Z`} fill="#ffb03b" stroke="#fff3c4" strokeWidth={5} />
      <circle cx={540} cy={990} r={90} fill="#ffcf7a" opacity={0.16} />
    </>
  ),
};

export const classroom: SetDef = {
  light: lights(-1, '#d6f0ff'),
  Back: ({time, frame, uid, far}) => (
    <>
      <Room uid={uid} top="#f7dfb8" bottom="#f3cf9f" floor="#b9794a">
        <rect x={-460} y={880} width={2000} height={320} fill="#7fb9a0" />
        <path d="M -460 880 H 1540" stroke={ink('#7fb9a0')} strokeWidth={6} />
        <Window uid={uid} time={time} x={-300} y={340} w={330} h={460} seed={45} frame={frame} frameColor="#fff6e6" shift={far(0.12)} />
        <Box x={130} y={330} w={820} h={520} c="#b9794a" r={12} />
        <rect x={158} y={358} width={764} height={452} rx={6} fill="#2f6b57" />
        <path d="M 180 380 Q 500 340 900 400 L 900 480 Q 500 420 180 470 Z" fill="#fff" opacity={0.05} />
        <g fontFamily={FONT} fontWeight={700} fill="#f2fff6" opacity={0.92}>
          <text x={540} y={460} textAnchor="middle" fontSize={66}>ЭКЗАМЕН</text>
          <text x={210} y={560} fontSize={44}>Вопрос 1</text>
          <text x={210} y={640} fontSize={44}>1812 год</text>
        </g>
        <g fill="none" stroke="#f2fff6" strokeWidth={7} strokeLinecap="round" opacity={0.85}>
          <path d="M 200 482 Q 540 506 880 480" />
          <path d="M 560 760 L 640 600 L 700 700 L 770 560 L 860 760" />
          <circle cx={820} cy={560} r={34} />
          <path d="M 210 700 H 440 M 210 744 H 380" />
        </g>
        <Box x={380} y={846} w={320} h={22} c="#d9a071" />
        <g transform="rotate(2 1150 520)">
          <Box x={1010} y={360} w={300} h={380} c="#bfe3f0" r={6}>
            <path d="M 40 90 C 90 40 150 80 190 60 C 260 60 270 130 220 160 C 190 220 110 180 80 220 C 30 200 20 130 40 90 Z" fill="#7fc98a" stroke="#4f9c62" strokeWidth={6} />
            <path d="M 110 270 C 160 240 230 260 220 310 C 180 350 110 330 110 270 Z" fill="#f2c14e" stroke="#c98a1e" strokeWidth={6} />
          </Box>
        </g>
      </Room>
      <Planks color="#b9794a" />
      <Pendant id={`${uid}cl`} x={540} len={90} c="#fff6e6" warm={0.2} />
      <Plant x={1180} y={1240} s={0.9} frame={frame} />
    </>
  ),
};

export const office: SetDef = {
  light: lights(1, '#9fe0ff'),
  Back: ({time, frame, uid, far}) => (
    <>
      <Room uid={uid} top="#dfe9f2" bottom="#c5d6e6" floor="#7d86a8">
        {[-260, 180, 620, 1060].map((x, i) => <Window key={x} uid={uid} time={time} x={x} y={300} w={370} h={560} seed={60 + i} frame={frame} frameColor="#5d6a8c" shift={far(0.14)} />)}
      </Room>
      <Planks color="#7d86a8" />
      {[160, 900].map((x) => <Pendant key={x} id={`${uid}o${x}`} x={x} len={60} c="#4d5780" warm={0.3} />)}
      {[-240, 840].map((x) => (
        <g key={x}>
          <Box x={x} y={1010} w={470} h={30} c="#d9a071" />
          <Box x={x + 30} y={1040} w={28} h={190} c="#4d5780" />
          <Box x={x + 410} y={1040} w={28} h={190} c="#4d5780" />
          <Box x={x + 210} y={968} w={44} h={42} c="#2c2a44" />
          <Box x={x + 110} y={790} w={250} h={180} c="#2c2a44" r={12}>
            <rect x={14} y={14} width={222} height={146} rx={6} fill="#e9f6ff" />
            <path d="M 34 130 V 90 M 74 130 V 60 M 114 130 V 78 M 154 130 V 40 M 194 130 V 54" stroke="#4a8fe0" strokeWidth={20} />
          </Box>
        </g>
      ))}
      <Plant x={470} y={1225} s={0.9} frame={frame} />
    </>
  ),
};

const RAYS = {day: ['#ffb03b', '#ff8a3c'], evening: ['#e8556a', '#b93a78'], night: ['#4a2f9c', '#2c1c6b']} as const;

export const burst: SetDef = {
  light: lights(1, '#fff1c9'),
  Back: ({time, frame}) => {
    const [a, b] = RAYS[time];
    return (
      <>
        <rect x={-900} y={-900} width={2900} height={3800} fill={b} />
        <g transform={`translate(540 900) rotate(${frame * 0.22})`}>
          {Array.from({length: 16}, (_, i) => <path key={i} d="M 0 0 L 2200 -216 L 2200 216 Z" transform={`rotate(${i * 22.5})`} fill={a} opacity={0.75} />)}
        </g>
        {Array.from({length: 60}, (_, i) => {
          const [cx, cy] = [-200 + (i % 10) * 160, 1240 + Math.floor(i / 10) * 110];
          return <circle key={i} cx={cx + (Math.floor(i / 10) % 2) * 80} cy={cy} r={16 + Math.floor(i / 10) * 8} fill={darker(b, 0.4)} opacity={0.35} />;
        })}
      </>
    );
  },
};
