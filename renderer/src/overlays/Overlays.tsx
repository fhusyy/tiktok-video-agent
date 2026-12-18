/* eslint-disable ts-patterns/no-magic-numbers -- вёрстка оверлеев: размеры шрифтов, отступы, цвета и параметры пружин — данные стиля */
import {AbsoluteFill, Easing, interpolate, spring} from 'remotion';
import {FONT} from '../fonts';
import {hash} from '../layout';
import {SCENE_FPS, useSceneFrame} from '../time';
import type {Overlay, SubtitleChunk} from '../types';

// Тонкая тёмная обводка + мягкая тень: белый текст читается и на ночном городе, и на светлом столе
const SHADOW = '0 3px 14px rgba(0,0,0,0.75), 0 0 34px rgba(0,0,0,0.55)';
const OUTLINE = {WebkitTextStroke: '9px rgba(18,20,28,0.82)', paintOrder: 'stroke fill'} as const;

export const Subtitles = ({chunks}: {chunks: SubtitleChunk[]}) => {
  const frame = useSceneFrame();
  const chunk = chunks.find((c) => frame >= c.start && frame < c.end);
  if (!chunk) return null;
  const local = frame - chunk.start;
  const ease = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)} as const;
  const appear = interpolate(local, [0, 6], [0, 1], ease) * interpolate(chunk.end - frame, [0, 3], [0, 1], ease);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', top: '66%'}}>
      <div
        style={{
          fontFamily: FONT,
          ...OUTLINE,
          fontWeight: 700,
          fontSize: 58,
          lineHeight: 1.18,
          color: 'white',
          textAlign: 'center',
          maxWidth: 860,
          textShadow: SHADOW,
          opacity: appear,
          transform: `translateY(${(1 - appear) * 14}px)`,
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
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', top: '13%'}}>
      <div
        style={{
          fontFamily: FONT,
          ...OUTLINE,
          fontWeight: 800,
          fontSize: 118,
          letterSpacing: -2,
          color: 'white',
          textAlign: 'center',
          maxWidth: 940,
          lineHeight: 1.05,
          textShadow: SHADOW,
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
        const y = 1045 + row * 98 + hash(i + 7) * 12;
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
              fontSize: 48,
              padding: '14px 30px',
              borderRadius: 60,
              boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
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
        const angle = -Math.PI / 2 + (hash(n) - 0.5) * 2.4;
        const speed = 26 + hash(n + 11) * 22;
        const delay = Math.floor(hash(n + 5) * 6);
        const tt = Math.max(0, t - delay);
        const x = 540 + Math.cos(angle) * speed * tt;
        const y = 900 + Math.sin(angle) * speed * tt + 0.5 * GRAVITY * tt * tt;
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
