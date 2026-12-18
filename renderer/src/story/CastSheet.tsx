/* eslint-disable ts-patterns/no-magic-numbers -- отладочный лист: сетка персонажей для проверки рисовки в studio */
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Figure} from './Figure';
import type {Light} from './color';
import {figureAt} from './motion';
import type {Actor, Look, Mood, Pose} from './types';

const LIGHT: Light = {ambient: '#ffe9d6', amount: 0.25, rim: '#fff1c9', rimSide: 1, glow: 0.6};
const base: Look = {
  id: 'a', skin: '#f3b58c', hair: 'messy', hairColor: '#5b3220', eyes: '#2f9fd0', face: 'round', build: 'normal', outfit: 'hoodie',
  color: '#3b6fd8', accent: '#ffcf4a', pants: '#2f3550', beard: 'none', glasses: false, feminine: false, old: false, extra: 'none',
};
const CAST: readonly (readonly [Partial<Look>, Mood, Pose, number])[] = [
  [{}, 'neutral', 'idle', 0],
  [{extra: 'neural', eyes: '#18c5dd', hair: 'quiff', hairColor: '#2c2a44', color: '#f2f0ff', accent: '#22c3da'}, 'smug', 'explain', 0.7],
  [{hair: 'bun', hairColor: '#a3542c', feminine: true, outfit: 'dress', color: '#8a58c9', accent: '#ffd9ec', extra: 'curlers', eyes: '#4d9b5a', build: 'big'}, 'angry', 'hips', -0.8],
  [{hair: 'long', hairColor: '#e0a23c', feminine: true, face: 'oval', outfit: 'sweater', color: '#ef6d7f', accent: '#ffe3c2', eyes: '#5a8f3c', build: 'slim'}, 'love', 'idle', -0.6],
  [{hair: 'bald', hairColor: '#8a8794', old: true, beard: 'mustache', glasses: true, outfit: 'suit', color: '#4b4a66', accent: '#c4432f', face: 'square', build: 'big'}, 'suspicious', 'cross', 0.5],
  [{}, 'surprised', 'shrug', 0.4],
  [{}, 'cry', 'cry', -0.4],
  [{hair: 'curly', hairColor: '#1f1a24', skin: '#a86a43', outfit: 'apron', color: '#f2c14e', accent: '#3d9970', beard: 'stubble'}, 'laugh', 'wave', 0.8],
  [{hair: 'bob', hairColor: '#33203f', feminine: true, outfit: 'tee', color: '#59c3a3', accent: '#ffe066'}, 'scared', 'think', -0.7],
  [{extra: 'neural', eyes: '#18c5dd', hair: 'quiff', hairColor: '#2c2a44', color: '#f2f0ff', accent: '#22c3da'}, 'frozen', 'point', 0.6],
  [{hair: 'short', beard: 'beard', hairColor: '#c0592b', extra: 'cap', accent: '#d6453d'}, 'bored', 'phone', -0.6],
  [{extra: 'headphones', accent: '#ff7a59', hair: 'short'}, 'sad', 'offer', 1],
];

export const CastSheet = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: 'linear-gradient(#9fd2d8, #f6dcae)'}}>
      <svg viewBox="0 0 2400 2000" width="100%" height="100%">
        {CAST.map(([look, mood, pose, dir], i) => {
          const actor: Actor = {id: `c${i}`, x: 0, scale: 1, enter: 'none', enterAt: 0, leave: 'none', leaveAt: 0, behind: false, keys: [{t: 0, mood, pose, look: dir, item: pose === 'phone' ? 'phone' : pose === 'offer' ? 'brick' : 'none', wear: 'none'}]};
          const s = figureAt(actor, [], frame, i + 1);
          return (
            <g key={i} transform={`translate(${300 + (i % 4) * 600} ${640 + Math.floor(i / 4) * 660}) scale(0.62)`}>
              <Figure look={{...base, ...look}} s={s} light={LIGHT} frame={frame} uid={`c${i}`} />
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
