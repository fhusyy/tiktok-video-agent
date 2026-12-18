/* eslint-disable ts-patterns/no-magic-numbers -- модель ноутбука и вёрстка экрана: размеры и отступы в пикселях/метрах — данные модели */
import {useMemo} from 'react';
import * as THREE from 'three';
import {FONT} from '../fonts';
import {LAPTOP_POS} from '../layout';
import type {ScreenState} from '../types';
import {Box} from './soft';
import {keyboardTexture, makeCanvas} from './textures';

const SCREEN_W = 1280;
const SCREEN_H = 800;
const TYPE_CHARS_PER_FRAME = 2.2;
const LID_TILT = -0.28;
// Кадр проходит через тональную кривую объектива: экран задаётся ярче единицы, чтобы не потускнел
const SCREEN_GAIN = new THREE.Color(1.8, 1.8, 1.8);

const wrap = (g: CanvasRenderingContext2D, text: string, maxW: number): string[] =>
  text.split(' ').reduce<string[]>((lines, word) => {
    const last = lines.at(-1) ?? '';
    const candidate = last ? `${last} ${word}` : word;
    return g.measureText(candidate).width > maxW && last ? [...lines, word] : [...lines.slice(0, -1), candidate];
  }, []);

const roundRect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

// Холст экрана и его рисовальщик: контекст живёт в замыкании, наружу отдаётся только paint()
const makeScreenPainter = () => {
  const [canvas, g] = makeCanvas(SCREEN_W, SCREEN_H);
  const paint = (s: ScreenState | undefined, frame: number) => {
    g.fillStyle = '#1d1e23';
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    if (!s) return;
    // шапка приложения
    g.fillStyle = '#26272e';
    g.fillRect(0, 0, SCREEN_W, 74);
    g.fillStyle = s.accent;
    g.beginPath();
    g.arc(48, 37, 16, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e9e9ee';
    g.font = `700 30px ${FONT}`;
    g.fillText(s.app, 78, 48);

    // сообщения: последнее «печатается»
    const typed = Math.max(0, (frame - s.start) * TYPE_CHARS_PER_FRAME);
    g.font = `600 40px ${FONT}`;
    const blocks = s.messages.map((m, i) => {
      const isLast = i === s.messages.length - 1;
      const text = isLast ? m.text.slice(0, Math.floor(typed)) : m.text;
      const maxW = m.role === 'user' ? 820 : 1080;
      return {m, lines: wrap(g, text, maxW)};
    });
    const lineH = 52;
    const heights = blocks.map((b) => b.lines.length * lineH + 40);
    const total = heights.reduce((a, b) => a + b + 22, 0);
    const startY = Math.min(100, 640 - total);
    blocks.reduce((y, b, i) => {
      const h = heights[i];
      const widths = b.lines.map((l) => g.measureText(l).width);
      const w = Math.max(60, ...widths) + 44;
      const x = b.m.role === 'user' ? SCREEN_W - 50 - w : 50;
      g.fillStyle = b.m.role === 'user' ? '#30333f' : '#24252b';
      roundRect(g, x, y, w, h, 22);
      g.fillStyle = '#ececf1';
      b.lines.forEach((l, j) => g.fillText(l, x + 22, y + 58 + j * lineH));
      return y + h + 22;
    }, startY);

    // поле ввода
    g.fillStyle = '#2a2b33';
    roundRect(g, 50, 680, SCREEN_W - 100, 80, 26);
    g.fillStyle = '#7d7f8c';
    g.font = `500 28px ${FONT}`;
    g.fillText('Сообщение…', 84, 730);

    if (s.banner) {
      g.fillStyle = 'rgba(120,16,22,0.96)';
      roundRect(g, 120, 470, SCREEN_W - 240, 150, 20);
      g.strokeStyle = '#ff5a5f';
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(120, 470, SCREEN_W - 240, 150, 20);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.font = `800 46px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(`⚠ ${s.banner.title}`, SCREEN_W / 2, 535);
      g.font = `600 30px ${FONT}`;
      g.fillStyle = '#ffc9cb';
      g.fillText(s.banner.subtitle, SCREEN_W / 2, 585);
      g.textAlign = 'left';
    }
  };
  return {canvas, paint};
};

export const Laptop = ({screen, frame}: {screen: ScreenState | undefined; frame: number}) => {
  const {canvas, paint} = useMemo(makeScreenPainter, []);
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [canvas]);
  const keys = useMemo(keyboardTexture, []);
  paint(screen, frame);
  tex.needsUpdate = true;

  return (
    <group position={LAPTOP_POS as unknown as [number, number, number]}>
      {/* корпус с клавиатурой */}
      <Box p={[0, 0.008, 0.11]} s={[0.388, 0.016, 0.268]} round={0.0078} color="#4a4e58" metal={0.5} rough={0.38} />
      <mesh position={[0, 0.0165, 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.33, 0.15]} />
        <meshStandardMaterial map={keys} roughness={0.8} />
      </mesh>
      {/* крышка на шарнире у задней кромки */}
      <group position={[0, 0.016, -0.02]} rotation={[LID_TILT, 0, 0]}>
        <Box p={[0, 0.127, 0]} s={[0.388, 0.256, 0.011]} round={0.0054} color="#4a4e58" metal={0.5} rough={0.38} />
        <mesh position={[0, 0.127, 0.0059]}>
          <planeGeometry args={[0.352, 0.22]} />
          <meshBasicMaterial map={tex} color={SCREEN_GAIN} toneMapped={false} />
        </mesh>
        <pointLight position={[0, 0.13, 0.15]} color="#9fb0ff" intensity={0.35} distance={0.9} />
      </group>
    </group>
  );
};
