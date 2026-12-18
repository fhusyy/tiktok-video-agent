/* eslint-disable ts-patterns/no-magic-numbers -- вёрстка оверлеев: размеры шрифтов, отступы, цвета и параметры пружин — данные стиля */
import {AbsoluteFill, Easing, interpolate, spring} from 'remotion';
import {FONT} from '../fonts';
import {hash} from '../layout';
import {SCENE_FPS, useSceneFrame} from '../time';
import type {Overlay, SubtitleChunk} from '../types';


// Подписи как в мультиках: крупно, по 1-3 слова, белые с толстой чёрной обводкой — читаются и на белом роботе
const HEAVY = {WebkitTextStroke: '16px #120d12', paintOrder: 'stroke fill'} as const;
const CAPTION_WORDS = 3;

export const Subtitles = ({chunks}: {chunks: SubtitleChunk[]}) => {
  const frame = useSceneFrame();
  const phrase = chunks.find((c) => frame >= c.start && frame < c.end);
  if (!phrase) return null;
  // Фраза делится на куски по 1-3 слова, каждый держится свою долю времени фразы
  const words = phrase.text.split(' ');
  const parts = Math.ceil(words.length / CAPTION_WORDS);
  const per = (phrase.end - phrase.start) / parts;
  const k = Math.min(parts - 1, Math.floor((frame - phrase.start) / per));
  const chunk = {
    ...phrase,
    start: phrase.start + k * per,
    end: phrase.start + (k + 1) * per,
    text: words.slice(k * CAPTION_WORDS, (k + 1) * CAPTION_WORDS).join(' '),
    prefix: k === 0 ? phrase.prefix : '',
  };
  const local = frame - chunk.start;
  const ease = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)} as const;
  const appear = interpolate(local, [0, 6], [0, 1], ease) * interpolate(chunk.end - frame, [0, 3], [0, 1], ease);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', top: '62%'}}>
      <div
        style={{
          fontFamily: FONT,
          ...HEAVY,
          fontWeight: 900,
          fontSize: 92,
          lineHeight: 1.08,
          color: 'white',
          textAlign: 'center',
          maxWidth: 900,
          textShadow: '0 6px 0 #120d12, 0 10px 30px rgba(0,0,0,0.5)',
          opacity: appear,
          transform: `scale(${0.82 + appear * 0.18})`,
        }}
      >
        {chunk.prefix && <span style={{fontStyle: 'italic', fontWeight: 600, opacity: 0.85}}>({chunk.prefix}) </span>}
        {chunk.text}
      </div>
    </AbsoluteFill>
  );
};

export const Hook = ({text, end}: {text: string; end: number}) => {
  const frame = useSceneFrame();
  if (!text || frame >= end) return null;
  const s = spring({frame, fps: SCENE_FPS, config: {damping: 12, stiffness: 140}});
  const out = interpolate(frame, [end - 8, end], [1, 0], {extrapolateLeft: 'clamp'});
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', top: '11%'}}>
      <div
        style={{
          fontFamily: FONT,
          ...HEAVY,
          fontWeight: 900,
          fontSize: 124,
          letterSpacing: -2,
          color: '#ffd23f',
          textAlign: 'center',
          maxWidth: 940,
          lineHeight: 1.05,
          textShadow: '0 8px 0 #120d12, 0 12px 40px rgba(0,0,0,0.6)',
          opacity: out,
          transform: `scale(${0.6 + s * 0.4})`,
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

const PILL_COLORS = ['#ff4f9a', '#2dd4a7', '#4f8bff', '#ff9f2d', '#a46bff'];

const Stickers = ({o}: {o: Extract<Overlay, {type: 'stickers'}>}) => {
  const frame = useSceneFrame();
  const fade = interpolate(frame, [o.end - 8, o.end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{opacity: fade}}>
      {o.items.map((word, i) => {
        const s = spring({frame: frame - o.start - i * 4, fps: SCENE_FPS, config: {damping: 9, stiffness: 160}});
        const col = i % 2;
        const row = Math.floor(i / 2);
        // Колонка прижата к своему краю, а ширина ограничена: длинное слово не вылезет за кадр
        const inset = 60 + hash(i + 1) * 70;
        const side = col ? {right: inset} : {left: inset};
        // Полоса между лицом (выше) и субтитрами (ниже): наклейки не закрывают ни то, ни другое
        const y = 330 + row * 130 + hash(i + 7) * 16;
        const rot = (hash(i + 3) - 0.5) * 14;
        const float = Math.sin((frame + i * 9) * 0.08) * 6;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              ...side,
              maxWidth: 460,
              textAlign: 'center',
              lineHeight: 1.1,
              top: y + float,
              transform: `scale(${s}) rotate(${rot}deg)`,
              background: PILL_COLORS[i % PILL_COLORS.length],
              color: 'white',
              fontFamily: FONT,
              fontWeight: 800,
              fontSize: 64,
              padding: '16px 38px',
              borderRadius: 60,
              border: '6px solid #120d12',
              boxShadow: '0 8px 0 #120d12',
            }}
          >
            {word}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const PARTICLES_PER_ITEM = 4;
const GRAVITY = 1.1;

const EmojiBurst = ({o}: {o: Extract<Overlay, {type: 'emoji'}>}) => {
  const frame = useSceneFrame();
  const t = frame - o.start;
  const particles = o.items.flatMap((e, i) => Array.from({length: PARTICLES_PER_ITEM}, (_, k) => ({e, n: i * PARTICLES_PER_ITEM + k})));
  return (
    <AbsoluteFill>
      {particles.map(({e, n}) => {
        // Всплеск летит из нижних углов вверх по краям кадра: лицо в центре остаётся открытым
        const fromLeft = n % 2 === 0;
        const angle = -Math.PI / 2 + (fromLeft ? -1 : 1) * (0.15 + hash(n) * 0.35);
        const speed = 30 + hash(n + 11) * 20;
        const delay = Math.floor(hash(n + 5) * 6);
        const tt = Math.max(0, t - delay);
        const x = (fromLeft ? 150 : 930) + Math.cos(angle) * speed * tt;
        const y = 1250 + Math.sin(angle) * speed * tt + 0.5 * GRAVITY * tt * tt;
        const size = 70 + hash(n + 2) * 60;
        const life = interpolate(t, [o.end - o.start - 10, o.end - o.start], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        const pop = interpolate(tt, [0, 5], [0.2, 1], {extrapolateRight: 'clamp'});
        return (
          <div
            key={n}
            style={{
              position: 'absolute',
              left: x - size / 2,
              top: y - size / 2,
              fontSize: size,
              opacity: tt > 0 ? life : 0,
              transform: `scale(${pop}) rotate(${(hash(n + 8) - 0.5) * 60 + tt * 3}deg)`,
            }}
          >
            {e}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const Overlays = ({overlays}: {overlays: Overlay[]}) => {
  const frame = useSceneFrame();
  const active = overlays.filter((o) => frame >= o.start && frame < o.end);
  return (
    <>
      {active.map((o, i) => (o.type === 'emoji' ? <EmojiBurst key={i} o={o} /> : <Stickers key={i} o={o} />))}
    </>
  );
};

// Лёгкая виньетка и едва заметное зерно поверх кадра
export const Grade = () => {
  const frame = useSceneFrame();
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.08) 72%, rgba(0,0,0,0.26) 100%)'}} />
      <AbsoluteFill
        style={{
          opacity: 0.035,
          backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' seed='${Math.floor(frame) % 8}'/></filter><rect width='240' height='240' filter='url(%23n)'/></svg>")`,
        }}
      />
    </AbsoluteFill>
  );
};
