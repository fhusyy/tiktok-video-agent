import type {Beat, Emotion} from '../types';
import {ampAt, beatAt, clamp01, hash, type Placed} from '../layout';

export type Face = {
  browAngle: number;
  browLift: number;
  browAsym: number;
  eyeOpen: number;
  smile: number;
  jaw: number; // насколько рот приоткрыт сам по себе, без голоса
  tilt: number; // наклон головы к плечу
  blush: number;
};

// Мимика по эмоции: наклон бровей (+ «домиком» к центру), подъём, асимметрия, раскрытие глаз, улыбка
/* eslint-disable ts-patterns/no-magic-numbers -- таблицы мимики и реакций: значения подобраны на глаз, это данные, а не логика */
const FACES: Record<Emotion, Face> = {
  neutral: {browAngle: 0, browLift: 0, browAsym: 0, eyeOpen: 1, smile: 0.12, jaw: 0, tilt: 0, blush: 0.35},
  happy: {browAngle: -0.12, browLift: 0.006, browAsym: 0, eyeOpen: 0.82, smile: 1, jaw: 0.22, tilt: 0.07, blush: 1},
  angry: {browAngle: 0.38, browLift: -0.008, browAsym: 0, eyeOpen: 0.75, smile: -0.6, jaw: 0.05, tilt: 0, blush: 0.7},
  sad: {browAngle: -0.4, browLift: 0.004, browAsym: 0, eyeOpen: 0.85, smile: -0.8, jaw: 0, tilt: -0.08, blush: 0.2},
  surprised: {browAngle: -0.1, browLift: 0.018, browAsym: 0, eyeOpen: 1.28, smile: -0.05, jaw: 0.4, tilt: 0, blush: 0.3},
  suspicious: {browAngle: 0.25, browLift: -0.004, browAsym: 0.012, eyeOpen: 0.55, smile: -0.2, jaw: 0, tilt: 0.09, blush: 0.2},
  whisper: {browAngle: -0.05, browLift: 0.004, browAsym: 0, eyeOpen: 0.9, smile: 0.1, jaw: 0.05, tilt: 0.05, blush: 0.4},
};

// Слушатели не стоят с каменным лицом: на эмоцию говорящего у них своя, более сдержанная
const REACTIONS: Record<Emotion, {emotion: Emotion; weight: number}> = {
  neutral: {emotion: 'neutral', weight: 1},
  happy: {emotion: 'happy', weight: 0.4},
  angry: {emotion: 'surprised', weight: 0.45},
  sad: {emotion: 'sad', weight: 0.5},
  surprised: {emotion: 'surprised', weight: 0.5},
  suspicious: {emotion: 'suspicious', weight: 0.4},
  whisper: {emotion: 'suspicious', weight: 0.25},
};

// Окна сглаживания в кадрах сцены: чем шире, тем мягче переход
const FACE_WINDOW = 5;
const TURN_WINDOW = 9;
const VOICE_WINDOW = 2;
const GESTURE_WINDOW = 14;
const WINDOW_SAMPLES = 13;
/* eslint-enable ts-patterns/no-magic-numbers */

const DOUBLE = 2;
const TWO_PI = Math.PI * DOUBLE;
const HALF = 0.5;

// Колокол Ханна на [-1, 1]: значение в кадре — взвешенное среднее соседних моментов. Рывков между репликами не остаётся
const KERNEL = Array.from({length: WINDOW_SAMPLES}, (_, i) => {
  const at = ((i + 1) / (WINDOW_SAMPLES + 1)) * DOUBLE - 1;
  return {at, weight: HALF * (1 + Math.cos(Math.PI * at))};
});
const KERNEL_SUM = KERNEL.reduce((sum, k) => sum + k.weight, 0);

const smooth = (value: (frame: number) => number, frame: number, window: number): number =>
  KERNEL.reduce((sum, k) => sum + value(frame + k.at * window) * k.weight, 0) / KERNEL_SUM;

const mixFaces = (a: Face, b: Face, t: number): Face => ({
  browAngle: a.browAngle + (b.browAngle - a.browAngle) * t,
  browLift: a.browLift + (b.browLift - a.browLift) * t,
  browAsym: a.browAsym + (b.browAsym - a.browAsym) * t,
  eyeOpen: a.eyeOpen + (b.eyeOpen - a.eyeOpen) * t,
  smile: a.smile + (b.smile - a.smile) * t,
  jaw: a.jaw + (b.jaw - a.jaw) * t,
  tilt: a.tilt + (b.tilt - a.tilt) * t,
  blush: a.blush + (b.blush - a.blush) * t,
});

export type Pose = {
  y: number;
  yaw: number;
  roll: number;
  pitch: number;
  stretch: number; // >1 — вытянут вверх, <1 — присел; объём сохраняется
  amp: number; // раскрытие рта по голосу
  gesture: number; // 0..1 — насколько подняты руки
  face: Face;
  kick: number; // затухающая «пружина» после начала реплики: реакция с перехлёстом, а не мгновенная смена позы
  gaze: number; // -1..1 — куда смотрят зрачки (влево/вправо)
};

const LOOK_BLEND = 0.55; // насколько персонаж поворачивается к говорящему

const targetYaw = (me: Placed, beat: Beat | undefined, all: readonly Placed[]) => {
  const speaker = all.find((c) => c.id === (beat?.speaker || beat?.focus));
  if (!speaker || speaker.id === me.id) return me.baseYaw;
  const toSpeaker = Math.atan2(speaker.pos[0] - me.pos[0], speaker.pos[2] - me.pos[2]);
  return me.baseYaw + (toSpeaker - me.baseYaw) * LOOK_BLEND;
};

const targetFace = (me: Placed, beat: Beat | undefined): Face => {
  if (!beat) return FACES.neutral;
  const actor = beat.speaker || beat.focus;
  if (!actor || actor === me.id) return FACES[beat.emotion];
  const {emotion, weight} = REACTIONS[beat.emotion];
  return mixFaces(FACES.neutral, FACES[emotion], weight);
};

type Move = {y: number; roll: number; pitch: number; stretch: number};
const STILL: Move = {y: 0, roll: 0, pitch: 0, stretch: 1};

/* eslint-disable ts-patterns/no-magic-numbers -- хореография: длительности фаз в кадрах и амплитуды движений — данные анимации */
// Прыжок по фазам: присел → взлетел и вытянулся → приземлился и спружинил
const jump = (t: number): Move => {
  if (t < 5) return {...STILL, stretch: 1 - 0.14 * Math.sin((t / 5) * (Math.PI / 2))};
  if (t < 19) {
    const u = (t - 5) / 14;
    return {...STILL, y: 0.062 * 4 * u * (1 - u), stretch: 1 - 0.14 * Math.pow(1 - clamp01(u * 4), 2) + 0.09 * Math.sin(u * Math.PI)};
  }
  const after = t - 19;
  return {...STILL, stretch: 1 - 0.13 * Math.exp(-after * 0.17) * Math.sin(after * 0.62 + 0.5)};
};

const shake = (t: number): Move => ({...STILL, roll: Math.sin(t * 0.95) * 0.13 * Math.exp(-t * 0.09) * clamp01(t / 3)});

const nod = (t: number): Move => ({...STILL, pitch: HALF * (1 - Math.cos(t * 0.48)) * 0.16 * Math.exp(-t * 0.035)});

const bounce = (t: number): Move => {
  const u = (t % 11) / 11;
  const fade = Math.exp(-Math.max(0, t - 30) * 0.05);
  const contact = Math.pow(1 - Math.sin(u * Math.PI), 4);
  return {...STILL, y: 0.11 * u * (1 - u) * fade, stretch: 1 + (0.03 - 0.09 * contact) * fade};
};
/* eslint-enable ts-patterns/no-magic-numbers */

const MOVES: Record<Beat['action'], (t: number) => Move> = {none: () => STILL, jump, shake, nod, bounce};

const ACTION_SETTLE = 6; // за сколько кадров движение гаснет к концу реплики

const moveOf = (me: Placed, beat: Beat | undefined, frame: number): Move => {
  const actor = beat?.speaker || beat?.focus;
  if (!beat || actor !== me.id) return STILL;
  const move = MOVES[beat.action](frame - beat.start);
  const keep = clamp01((beat.end - frame) / ACTION_SETTLE);
  return {y: move.y * keep, roll: move.roll * keep, pitch: move.pitch * keep, stretch: 1 + (move.stretch - 1) * keep};
};

// Пружина реакции: говорящий «включается» в реплику, слушатель вздрагивает чуть позже
const KICK_DECAY = 7;
const KICK_FREQ = 0.42;
const KICK_DELAY = 4;
const LISTENER_KICK = 0.45;
const GAZE_GAIN = 2.2;
const SACCADE_PERIOD = 37;
const SACCADE = 0.25;

const kickOf = (me: Placed, beat: Beat | undefined, frame: number) => {
  if (!beat) return 0;
  const mine = (beat.speaker || beat.focus) === me.id;
  const t = frame - beat.start - (mine ? 0 : KICK_DELAY);
  return t < 0 ? 0 : Math.exp(-t / KICK_DECAY) * Math.sin(t * KICK_FREQ) * (mine ? 1 : LISTENER_KICK);
};

const BREATH_SPEED = 0.07;
const BREATH_AMOUNT = 0.006;
const DRIFT_SPEED = 0.031;
const DRIFT_RATIO = 1.7; // вторая волна с некратной частотой: покачивание не выглядит зацикленным
const DRIFT_YAW = 0.035;
const DRIFT_ROLL = 0.014;
const TALK_STRETCH = 0.045;
const TALK_SWAY_SPEED = 0.16;
const TALK_SWAY = 0.028;
const TALK_NOD = 0.05;
const LOUD_TO_GESTURE = 1.5;
const KICK_PITCH = 0.09;
const KICK_STRETCH = 0.05;

const drift = (frame: number, phase: number) =>
  HALF * (Math.sin(frame * DRIFT_SPEED + phase) + Math.sin(frame * DRIFT_SPEED * DRIFT_RATIO + phase * DOUBLE));

export const poseOf = (me: Placed, beats: readonly Beat[], all: readonly Placed[], frame: number, seed: number): Pose => {
  const last = beats.at(-1);
  // После последней реплики держится её выражение: финальная реакция не обрывается
  const at = (f: number) => beatAt(beats, Math.max(0, f)) ?? last;
  const loudness = (f: number) => {
    const beat = at(f);
    return beat?.speaker === me.id ? ampAt(beat, f) : 0;
  };
  const faces = KERNEL.map((k) => targetFace(me, at(frame + k.at * FACE_WINDOW)));
  const face = faces.reduce(
    (mix, f, i) => ({share: mix.share + KERNEL[i].weight, face: mixFaces(mix.face, f, KERNEL[i].weight / (mix.share + KERNEL[i].weight))}),
    {share: 0, face: faces[0]},
  ).face;
  const amp = smooth(loudness, frame, VOICE_WINDOW);
  const gesture = clamp01(smooth(loudness, frame, GESTURE_WINDOW) * LOUD_TO_GESTURE);
  const phase = hash(seed) * TWO_PI;
  const move = moveOf(me, at(frame), frame);
  const breath = Math.sin(frame * BREATH_SPEED + phase) * BREATH_AMOUNT;
  const kick = kickOf(me, at(frame), frame);
  const yaw = smooth((f) => targetYaw(me, at(f), all), frame, TURN_WINDOW) + drift(frame, phase) * DRIFT_YAW;
  // Глаза опережают голову: смотрят туда, куда она ещё только поворачивается, плюс редкие короткие «перескоки»
  const saccade = (hash(Math.floor((frame + phase * 10) / SACCADE_PERIOD) + seed) - HALF) * SACCADE;
  const gaze = Math.max(-1, Math.min(1, (targetYaw(me, at(frame), all) - yaw) * GAZE_GAIN + saccade));
  return {
    y: move.y,
    yaw,
    roll: move.roll + face.tilt + drift(frame, phase + 1) * DRIFT_ROLL + Math.sin(frame * TALK_SWAY_SPEED) * TALK_SWAY * gesture,
    pitch: move.pitch + amp * TALK_NOD - kick * KICK_PITCH,
    stretch: move.stretch + breath + gesture * TALK_STRETCH * Math.sin(frame * TALK_SWAY_SPEED * DOUBLE) + kick * KICK_STRETCH,
    amp,
    gesture,
    face,
    kick,
    gaze,
  };
};
