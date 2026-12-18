/* eslint-disable ts-patterns/no-magic-numbers -- декорации дома: координаты и цвета — данные рисунка */
import {darker, ink, lighter} from '../color';
import {Box, Glow, lights, Pendant, Planks, Plant, Room, Window} from './kit';
import type {SetDef} from './kit';

const BOOKS = ['#e8556a', '#f2c14e', '#3fa7a0', '#7b6be0', '#ef8d63', '#59b36a'] as const;

const Books = ({x, y, n, seed}: {x: number; y: number; n: number; seed: number}) => (
  <g>
    {Array.from({length: n}, (_, i) => {
      const h = 62 + ((i * 37 + seed) % 34);
      return <Box key={i} x={x + i * 27} y={y - h} w={24} h={h} c={BOOKS[(i + seed) % BOOKS.length]} r={3} line={5} />;
    })}
  </g>
);

export const bedroom: SetDef = {
  light: lights(1, '#59e6ff'),
  Back: ({time, frame, uid, far}) => {
    const night = time !== 'day';
    const wall = night ? ['#2a2358', '#4a3a86'] : ['#f3cfa8', '#f7e2c4'];
    const floor = night ? '#4a3560' : '#c98f5c';
    return (
      <>
        <Room uid={uid} top={wall[0]} bottom={wall[1]} floor={floor}>
          <Window uid={uid} time={time} x={130} y={330} w={330} h={420} seed={3} frame={frame} frameColor={night ? '#8f7fc9' : '#fff4e2'} curtain={night ? '#6f4fb8' : '#ef8d63'} shift={far(0.12)} />
          {/* гирлянда */}
          <path d="M -300 210 Q 100 330 520 220 T 1400 210" fill="none" stroke="#1d1640" strokeWidth={5} />
          {Array.from({length: 17}, (_, i) => {
            const x = -260 + i * 98;
            const y = 252 + Math.sin(i * 0.78) * 26;
            const on = 0.6 + 0.4 * Math.sin(frame * 0.09 + i * 2.1);
            return (
              <g key={i}>
                <circle cx={x} cy={y} r={26} fill={BOOKS[i % 6]} opacity={on * 0.25} />
                <circle cx={x} cy={y} r={10} fill={lighter(BOOKS[i % 6], 0.4)} opacity={0.5 + on * 0.5} />
              </g>
            );
          })}
          <g transform="translate(96 60) rotate(-3 540 370) scale(0.8)">
            <Box x={440} y={240} w={210} h={270} c="#1f2a5c" r={6}>
              <circle cx={105} cy={110} r={56} fill="#ff7a59" />
              <path d="M 26 190 L 80 120 L 116 160 L 146 128 L 190 190 Z" fill="#59e6ff" opacity={0.85} />
              <path d="M 40 222 H 170" stroke="#fff" strokeWidth={12} strokeLinecap="round" />
            </Box>
          </g>
          <Box x={920} y={560} w={330} h={22} c="#b9794a" />
          <Books x={938} y={558} n={8} seed={2} />
        </Room>
        <Planks color={floor} />
        <ellipse cx={540} cy={1400} rx={560} ry={110} fill={night ? '#6a4fb0' : '#ef9f6a'} stroke={darker(night ? '#6a4fb0' : '#ef9f6a', 0.4)} strokeWidth={8} opacity={0.85} />
        <ellipse cx={540} cy={1400} rx={440} ry={78} fill="none" stroke="#fff" strokeWidth={7} strokeDasharray="26 20" opacity={0.3} />
        {/* кровать */}
        <Box x={-360} y={890} w={50} h={360} c="#a5643d" r={18} />
        <path d="M -330 1060 C -200 1000 60 1004 160 1056 V 1230 H -330 Z" fill="#59a6c9" stroke={ink('#59a6c9')} strokeWidth={7} strokeLinejoin="round" />
        <path d="M -310 1010 C -280 960 -150 960 -120 1012 C -110 1060 -300 1066 -310 1010 Z" fill="#fbf3ea" stroke={ink('#cdbfae')} strokeWidth={6} />
        <path d="M -120 1030 C -60 1090 60 1080 160 1060" fill="none" stroke="#3f86a8" strokeWidth={8} opacity={0.6} />
        {/* стол с компьютером */}
        {night && <Glow id={`${uid}pc`} x={1010} y={860} r={520} c="#46e0ff" o={0.45 + 0.05 * Math.sin(frame * 0.3)} />}
        <Box x={800} y={1010} w={560} h={34} c="#c98b4e" />
        <Box x={836} y={1044} w={34} h={190} c="#a86c38" />
        <Box x={1150} y={1044} w={180} h={190} c="#b9794a" />
        <Box x={1000} y={960} w={60} h={50} c="#2c2a44" />
        <Box x={860} y={730} w={350} h={234} c="#2c2a44" r={16}>
          <rect x={16} y={16} width={318} height={196} rx={8} fill="#123a5c" />
          <path d="M 40 54 H 190 M 40 88 H 250 M 64 122 H 220 M 64 156 H 170" stroke="#59e6ff" strokeWidth={12} strokeLinecap="round" />
          {Math.floor(frame / 16) % 2 === 0 && <rect x={186} y={146} width={14} height={22} fill="#fff" />}
        </Box>
        <Box x={870} y={990} w={190} h={20} c="#4a466e" r={6} />
      </>
    );
  },
};

const PILE = [0, 1, 2, 3, 4, 5, 6] as const;

export const kitchen: SetDef = {
  light: lights(-1, '#ffd08a'),
  Back: ({time, frame, uid, far}) => {
    const night = time === 'night';
    const top = night ? '#3c4a78' : '#ffe3b3';
    const wall = night ? '#52639a' : '#ffeccb';
    const cab = night ? '#3f7f8c' : '#4fb0a5';
    return (
      <>
        <Room uid={uid} top={top} bottom={wall} floor={night ? '#5d4f78' : '#d9a071'}>
          <g stroke={darker(wall, 0.18)} strokeWidth={4} opacity={0.6}>
            {Array.from({length: 22}, (_, i) => <line key={i} x1={-440 + i * 92} y1={690} x2={-440 + i * 92} y2={960} />)}
            <path d="M -460 780 H 1540 M -460 870 H 1540" />
          </g>
          <Window uid={uid} time={time} x={380} y={330} w={320} h={330} seed={11} frame={frame} frameColor="#fff6e6" curtain="#ef7a6a" shift={far(0.12)} />
          {[-330, -120, 800, 1010].map((x) => (
            <Box key={x} x={x} y={270} w={196} h={370} c={cab} r={12}>
              <rect x={24} y={26} width={148} height={316} rx={8} fill="none" stroke={darker(cab, 0.4)} strokeWidth={6} />
              <circle cx={x > 400 ? 34 : 162} cy={300} r={10} fill="#ffd98a" stroke={ink(cab)} strokeWidth={4} />
            </Box>
          ))}
        </Room>
        <Planks color="#c98a5c" />
        <Pendant id={`${uid}lamp`} x={540} len={120} c="#f2c14e" warm={night ? 0.6 : 0.25} />
        {/* плита */}
        <Box x={-330} y={960} w={1240} h={34} c="#f5e7d3" r={6} />
        {[-310, -90, 130, 350, 570].map((x) => (
          <Box key={x} x={x} y={994} w={212} h={236} c={cab} r={8}>
            <rect x={20} y={22} width={172} height={188} rx={8} fill="none" stroke={darker(cab, 0.4)} strokeWidth={6} />
            <path d="M 76 44 H 136" stroke="#ffd98a" strokeWidth={11} strokeLinecap="round" />
          </Box>
        ))}
        {/* раковина и гора посуды */}
        <path d={`M 470 958 V 850 C 470 790 566 790 566 850 V 876`} fill="none" stroke={ink('#b9c6d8')} strokeWidth={30} strokeLinecap="round" />
        <path d={`M 470 958 V 850 C 470 790 566 790 566 850 V 876`} fill="none" stroke="#cfdbe8" strokeWidth={17} strokeLinecap="round" />
        <path d="M 0 -12 C 9 2 9 12 0 14 C -9 12 -9 2 0 -12 Z" transform={`translate(566 ${896 + ((frame * 2.2) % 62)})`} fill="#9fdcff" stroke="#3d86c6" strokeWidth={3} />
        {PILE.map((i) => (
          <ellipse key={i} cx={640 + Math.sin(i * 2.4) * 16} cy={946 - i * 23} rx={92 - i * 3} ry={21} fill={i % 2 ? '#f5f3f0' : '#bfe3e0'} stroke={ink('#8fa3b8')} strokeWidth={6} transform={`rotate(${Math.sin(i * 3.1) * 5 + Math.sin(frame * 0.08 + i) * 0.8} 640 950)`} />
        ))}
        <Box x={604} y={742} w={64} h={56} c="#ef7a6a" r={10} />
        {/* холодильник */}
        <Box x={930} y={520} w={320} h={716} c="#e9eef5" r={26}>
          <path d="M 4 250 H 316" stroke={ink('#b9c6d8')} strokeWidth={6} />
          <path d="M 40 90 V 200 M 40 300 V 430" stroke={ink('#b9c6d8')} strokeWidth={15} strokeLinecap="round" />
          <rect x={120} y={70} width={96} height={76} rx={4} fill="#ffe08a" transform="rotate(-5 160 100)" />
          <rect x={176} y={320} width={86} height={106} rx={4} fill="#ff9fb4" transform="rotate(6 210 370)" />
          <circle cx={168} cy={72} r={10} fill="#e8556a" />
          <circle cx={222} cy={322} r={10} fill="#3fa7a0" />
        </Box>
        <Plant x={-250} y={960} s={0.62} frame={frame} />
      </>
    );
  },
};
