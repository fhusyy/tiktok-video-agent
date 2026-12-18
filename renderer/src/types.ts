// Данные, которые Python-часть агента передаёт рендеру (props.json).
// Все времена — в кадрах сцены: их всегда 30 в секунду, с какой бы частотой ни рендерилось видео (см. time.ts).

export type CharacterKind = 'cube' | 'robot' | 'human';
export type Emotion = 'neutral' | 'happy' | 'angry' | 'sad' | 'surprised' | 'suspicious' | 'whisper';
export type Action = 'none' | 'jump' | 'shake' | 'nod' | 'bounce';

export type LocationName = 'cozy_room' | 'night_room' | 'office' | 'kitchen' | 'street';

export type Character = {
  id: string;
  kind: CharacterKind;
  name: string;
  color: string;
};

export type Beat = {
  start: number;
  end: number;
  speaker: string; // id персонажа или '' для паузы
  focus?: string; // чья это реакция в немой паузе
  emotion: Emotion;
  action: Action;
  amp: number[]; // громкость голоса по кадрам внутри реплики, 0..1 — для «губ» и подпрыгиваний
};

export type Shot = {
  start: number;
  name: 'wide' | 'desk' | 'closeup' | 'medium' | 'screen' | 'insert';
  target: string; // для closeup и medium — id персонажа, для insert — предмет (lamp, glass…)
};

export type ChatMessage = {role: 'user' | 'bot'; text: string};

export type ScreenState = {
  start: number;
  app: string; // название приложения в шапке
  accent: string;
  messages: ChatMessage[];
  banner: {title: string; subtitle: string} | null;
};

export type SubtitleChunk = {start: number; end: number; text: string; prefix: string};

export type Overlay =
  | {type: 'emoji'; start: number; end: number; items: string[]}
  | {type: 'stickers'; start: number; end: number; items: string[]};

export type SkitProps = {
  durationInFrames: number;
  fps: number; // частота кадров готового видео
  location: LocationName;
  light: number; // экспозиция сцены: 1 — как задумано, больше — светлее
  hook: {text: string; end: number};
  characters: Character[];
  beats: Beat[];
  shots: Shot[];
  screens: ScreenState[];
  subtitles: SubtitleChunk[];
  overlays: Overlay[];
};
