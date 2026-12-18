import {Composition} from 'remotion';
import {Skit} from './Skit';
import {CastSheet} from './story/CastSheet';
import {Story} from './story/Story';
import type {StoryProps} from './story/types';
import {SCENE_FPS} from './time';
import type {SkitProps} from './types';
import sample from '../sample-props.json';
import storySample from '../sample-story.json';

const WIDTH = 1080;
const HEIGHT = 1920;
const SHEET_WIDTH = 2400;
const SHEET_HEIGHT = 2000;

type Timed = {fps: number; durationInFrames: number};
const metadata = ({fps, durationInFrames}: Timed) => ({
  fps,
  durationInFrames: Math.round((durationInFrames * fps) / SCENE_FPS),
});

// Длительность и частота кадров берутся из props: Python-часть агента считает длительность по озвучке
export const Root = () => (
  <>
    <Composition
      id="Skit"
      component={Skit}
      width={WIDTH}
      height={HEIGHT}
      defaultProps={sample as SkitProps}
      calculateMetadata={({props}) => metadata(props)}
    />
    <Composition
      id="Story"
      component={Story}
      width={WIDTH}
      height={HEIGHT}
      defaultProps={storySample as StoryProps}
      calculateMetadata={({props}) => metadata(props)}
    />
    {/* лист персонажей со всеми эмоциями: только для проверки рисовки в studio */}
    <Composition id="CastSheet" component={CastSheet} width={SHEET_WIDTH} height={SHEET_HEIGHT} fps={SCENE_FPS} durationInFrames={SCENE_FPS} />
  </>
);
