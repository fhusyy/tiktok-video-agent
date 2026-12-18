// Данные анимированной истории: Python-часть агента собирает их из сценария и тайминга озвучки.
// Все времена — в кадрах сцены (30 в секунду).

export type Hair = 'messy' | 'short' | 'quiff' | 'curly' | 'long' | 'bob' | 'bun' | 'bald';
export type Outfit = 'hoodie' | 'tee' | 'sweater' | 'suit' | 'dress' | 'apron';
export type Beard = 'none' | 'stubble' | 'mustache' | 'beard';
export type Extra = 'none' | 'neural' | 'curlers' | 'cap' | 'headphones' | 'crown';
export type FaceShape = 'round' | 'oval' | 'square';
export type Build = 'slim' | 'normal' | 'big';

export type Mood =
  | 'neutral' | 'happy' | 'laugh' | 'smug' | 'angry' | 'sad' | 'cry' | 'surprised' | 'scared' | 'suspicious' | 'bored' | 'love' | 'frozen';
export type Pose =
  | 'idle' | 'hips' | 'explain' | 'point' | 'think' | 'facepalm' | 'shrug' | 'cheer' | 'offer' | 'phone' | 'wave' | 'cross' | 'cry';
export type Item =
  | 'none' | 'phone' | 'bread' | 'brick' | 'plate' | 'flower' | 'cup' | 'book' | 'money' | 'bag' | 'cat' | 'fish' | 'sword' | 'gift';
export type Wear = 'none' | 'salad' | 'bandage' | 'soot';

export type Look = {
  id: string;
  skin: string;
  hair: Hair;
  hairColor: string;
  eyes: string;
  face: FaceShape;
  build: Build;
  outfit: Outfit;
  color: string;
  accent: string;
  pants: string;
  beard: Beard;
  glasses: boolean;
  feminine: boolean;
  old: boolean;
  extra: Extra;
};

export type ActorKey = {
  t: number;
  mood: Mood;
  pose: Pose;
  look: number; // куда смотрит: -1 — влево, 0 — на зрителя, 1 — вправо
  item: Item;
  wear: Wear;
};

export type Actor = {
  id: string;
  x: number; // место на сцене в пикселях кадра
  scale: number;
  enter: 'none' | 'left' | 'right' | 'pop';
  enterAt: number;
  leave: 'none' | 'left' | 'right' | 'pop'; // уходит из кадра посреди сцены
  leaveAt: number;
  behind: boolean; // стоит за прилавком или столом
  keys: ActorKey[];
};

export type SetName = 'bedroom' | 'street' | 'kitchen' | 'shop' | 'cafe' | 'classroom' | 'office' | 'burst';
export type DayTime = 'day' | 'evening' | 'night';

export type StoryShot = {start: number; x: number; y: number; zoom: number; push: number};
export type Bubble = {start: number; end: number; actor: string; text: string; shout: boolean};
export type Badge = {start: number; end: number; text: string; color: string; low: boolean}; // low — внизу, на месте субтитров
export type Burst = {start: number; kind: 'stars' | 'hearts' | 'money' | 'question' | 'glitch' | 'shake'; actor: string};

export type StoryScene = {
  start: number;
  end: number;
  set: SetName;
  time: DayTime;
  actors: Actor[];
  shots: StoryShot[];
  bubbles: Bubble[];
  badges: Badge[];
  bursts: Burst[];
};

export type Voice = {start: number; end: number; speaker: string; amp: number[]};
export type CaptionWord = {start: number; end: number; text: string; accent: boolean};
export type Caption = {start: number; end: number; speaker: string; words: CaptionWord[]};
export type Meter = {label: string; color: string; icon: 'bolt' | 'brain' | 'heart' | 'coin' | 'star' | 'skull'; keys: {t: number; value: number}[]};

export type StoryProps = {
  style: 'story';
  durationInFrames: number;
  fps: number;
  title: string;
  titleEnd: number;
  accent: string;
  looks: Look[];
  scenes: StoryScene[];
  voices: Voice[];
  captions: Caption[];
  meters: Meter[];
};
