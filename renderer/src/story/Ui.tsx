/* eslint-disable ts-patterns/no-magic-numbers -- вёрстка надписей: размеры, отступы и параметры пружин — данные стиля */
import type {CSSProperties} from 'react';
import {AbsoluteFill, interpolate, spring} from 'remotion';
import {SCENE_FPS} from '../time';
import {ink, lighter, mix} from './color';
import {FONT} from './font';
import {easeOut} from './motion';
import type {Badge, Bubble, Caption, Meter} from './types';

const DARK = '#1a1030';
// Безопасные зоны TikTok: сверху вкладки ленты (~170 px), снизу описание и музыка (~420 px), справа кнопки
const CAPTION_TOP = 1150;
const METERS_TOP = 186;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const pop = (frame: number, damping = 11): number => spring({frame, fps: SCENE_FPS, config: {damping, stiffness: 190, mass: 0.7}});
const outline = (w: number, c = DARK): CSSProperties => ({WebkitTextStroke: `${w}px ${c}`, paintOrder: 'stroke fill'});

// Подписи: фраза целиком на экране, слово загорается и подпрыгивает ровно тогда, когда его произносят
export const Captions = ({captions, frame, accent, hero}: {captions: readonly Caption[]; frame: number; accent: string; hero: string}) => {
  const c = captions.find((x) => frame >= x.start && frame < x.end);
  if (!c) return null;
  const appear = easeOut((frame - c.start) / 5);
  const said = c.speaker ? lighter(hero, 0.3) : '#ffffff';
  return (
    <AbsoluteFill style={{alignItems: 'center', top: CAPTION_TOP, height: 260, justifyContent: 'center'}}>
      <div style={{width: 960, textAlign: 'center', textWrap: 'balance', fontFamily: FONT, fontWeight: 900, fontSize: 84, lineHeight: 1.08, letterSpacing: -1, opacity: appear, transform: `translateY(${(1 - appear) * 24}px)`}}>
        {c.words.map((w, i) => {
          const t = frame - w.start;
          const on = t >= 0;
          const hop = on ? Math.sin(Math.min(1, t / 8) * Math.PI) : 0;
          const lit = w.accent ? accent : said;
          return (
            <span key={i}>
              <span
                style={{
                  ...outline(16),
                  display: 'inline-block',
                  padding: '0 0.08em', // запас под подпрыгивание: увеличенное слово не съедает пробел соседа
                  color: on ? lit : '#9c93b8',
                  transform: `translateY(${-hop * 12}px) scale(${1 + hop * (w.accent ? 0.1 : 0.05)})`,
                  filter: 'drop-shadow(0 7px 0 rgba(16,8,36,0.55))',
                }}
              >
                {w.text}
              </span>{' '}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

type BubbleProps = {b: Bubble; frame: number; x: number; y: number};
// Облачко реплики: растёт из хвостика, который смотрит на говорящего
export const SpeechBubble = ({b, frame, x, y}: BubbleProps) => {
  const s = pop(frame - b.start) * interpolate(b.end - frame, [0, 5], [0, 1], clamp);
  const left = Math.max(60, Math.min(1080 - 60 - 620, x - 310));
  const wobble = Math.sin(frame * 0.09) * 1.2;
  return (
    <div style={{position: 'absolute', left, width: 620, bottom: 1920 - y, display: 'flex', justifyContent: 'center', transformOrigin: `${x - left}px 100%`, transform: `scale(${s}) rotate(${wobble}deg)`}}>
      <div
        style={{
          position: 'relative', background: b.shout ? '#fff0c2' : '#ffffff', color: DARK, border: `9px solid ${DARK}`, borderRadius: 44, padding: '20px 34px 24px',
          fontFamily: FONT, fontWeight: 800, fontSize: b.text.length > 34 ? 44 : 54, lineHeight: 1.12, textAlign: 'center', boxShadow: '0 12px 0 rgba(16,8,36,0.35)',
        }}
      >
        {b.text}
        <svg width={64} height={54} viewBox="0 0 64 54" style={{position: 'absolute', left: '50%', bottom: -52, marginLeft: Math.max(-200, Math.min(200, x - left - 310)) - 32}}>
          <path d="M 6 0 L 30 46 L 56 0 Z" fill={b.shout ? '#fff0c2' : '#ffffff'} />
          <path d="M 6 2 L 30 46 L 56 2" fill="none" stroke={DARK} strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
};

// Ярлык-наклейка: место, время, итог сцены
export const BadgeTag = ({b, frame}: {b: Badge; frame: number}) => {
  const t = frame - b.start;
  const s = pop(t, 9) * interpolate(b.end - frame, [0, 6], [0, 1], clamp);
  const stamp = interpolate(t, [0, 7], [1.7, 1], {...clamp, easing: easeOut});
  return (
    <AbsoluteFill style={{alignItems: 'center', top: b.low ? 1215 : 372, height: 130}}>
      <div
        style={{
          transform: `rotate(${-3 + Math.sin(frame * 0.06) * 0.8}deg) scale(${s * stamp})`, background: b.color, border: `8px solid ${DARK}`, borderRadius: 22, padding: '8px 34px 12px',
          fontFamily: FONT, fontWeight: 900, fontSize: 60, color: '#fff', ...outline(10), boxShadow: '0 10px 0 rgba(16,8,36,0.45)', whiteSpace: 'nowrap',
        }}
      >
        {b.text}
      </div>
    </AbsoluteFill>
  );
};

const ICONS: Record<Meter['icon'], string> = {
  bolt: 'M 20 2 L 4 24 H 16 L 12 42 L 32 16 H 19 L 25 2 Z',
  brain: 'M 18 4 C 8 2 4 10 7 15 C 0 18 1 28 7 30 C 7 39 16 41 19 36 V 8 C 19 6 19 5 18 4 Z M 24 4 C 34 2 38 10 35 15 C 42 18 41 28 35 30 C 35 39 26 41 23 36 V 8 C 23 6 23 5 24 4 Z',
  heart: 'M 20 38 C -8 18 6 0 20 12 C 34 0 48 18 20 38 Z',
  coin: 'M 20 3 A 18 18 0 1 0 20.1 3 Z M 20 11 V 31 M 14 16 H 26',
  star: 'M 20 2 L 26 14 L 39 16 L 29 25 L 32 38 L 20 31 L 8 38 L 11 25 L 1 16 L 14 14 Z',
  skull: 'M 20 2 C 4 2 0 14 4 24 L 10 28 V 38 H 30 V 28 L 36 24 C 40 14 36 2 20 2 Z',
};

const valueAt = (m: Meter, frame: number): number =>
  m.keys.slice(1).reduce((v, k) => (frame > k.t ? v + (k.value - v) * easeOut((frame - k.t) / 18) : v), m.keys[0]?.value ?? 0);

// Шкалы вверху кадра — сквозной приём истории: зритель видит, как «состояние» героя меняется от сцены к сцене
export const Meters = ({meters, frame, from}: {meters: readonly Meter[]; frame: number; from: number}) => {
  if (!meters.length || frame < from) return null;
  return (
    <AbsoluteFill style={{top: METERS_TOP, height: 160, flexDirection: 'row', justifyContent: 'center', gap: 28, transform: `translateY(${(1 - pop(frame - from, 14)) * -300}px)`}}>
      {meters.map((m) => {
        const v = Math.round(valueAt(m, frame));
        const last = m.keys.reduce((found, k) => (frame >= k.t ? k.t : found), -99);
        const kick = Math.exp(-Math.max(0, frame - last) / 7) * (last > from ? 1 : 0);
        const low = v <= 15;
        const color = low ? mix(m.color, '#ff3b4e', 0.5 + 0.5 * Math.sin(frame * 0.5)) : m.color;
        return (
          <div key={m.label} style={{width: meters.length > 1 ? 450 : 720, transform: `scale(${1 + kick * 0.09}) rotate(${Math.sin(frame * 1.9) * kick * 2.4}deg)`}}>
            <div style={{display: 'flex', justifyContent: 'space-between', fontFamily: FONT, fontWeight: 900, fontSize: 44, color: '#fff', ...outline(11), padding: '0 10px 4px 64px'}}>
              <span>{m.label}</span>
              <span>{v}%</span>
            </div>
            <div style={{position: 'relative', height: 58, borderRadius: 30, background: '#2a1d4a', border: `8px solid ${DARK}`, boxShadow: '0 8px 0 rgba(16,8,36,0.4)'}}>
              <div style={{height: '100%', width: `${Math.max(0, Math.min(100, v))}%`, borderRadius: 20, background: `linear-gradient(${lighter(color, 0.45)}, ${color} 55%)`}} />
              <svg width={86} height={86} viewBox="-12 -12 66 66" style={{position: 'absolute', left: -34, top: -38, overflow: 'visible'}}>
                <circle cx={20} cy={20} r={30} fill={color} stroke={DARK} strokeWidth={6} />
                <path d={ICONS[m.icon]} fill="#fff" stroke={ink(color)} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" transform="translate(4 4) scale(0.8)" />
              </svg>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// Название истории на первых секундах: слова влетают по одному
export const Title = ({text, end, frame, accent}: {text: string; end: number; frame: number; accent: string}) => {
  if (!text || frame >= end) return null;
  const words = text.split(' ');
  const out = interpolate(frame, [end - 7, end], [1, 0], clamp);
  return (
    <AbsoluteFill style={{alignItems: 'center', top: 230, height: 420, opacity: out, transform: `translateY(${(1 - out) * -60}px)`}}>
      <div style={{width: 960, textAlign: 'center', fontFamily: FONT, fontWeight: 900, fontSize: text.length > 22 ? 124 : 150, lineHeight: 0.98, letterSpacing: -3}}>
        {words.map((w, i) => {
          const s = 0.72 + 0.28 * pop(frame + 8 - i * 2, 9); // первый кадр решает, листать ли дальше: название читается сразу
          return (
            <span key={i}>
              <span style={{display: 'inline-block', padding: '0 0.05em', color: i === words.length - 1 ? accent : '#fff', ...outline(24), filter: 'drop-shadow(0 12px 0 rgba(16,8,36,0.6))', transform: `scale(${s}) rotate(${(1 - s) * -14}deg)`}}>{w}</span>{' '}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
