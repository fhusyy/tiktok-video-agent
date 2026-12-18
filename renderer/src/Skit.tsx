import {useMemo} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useFontReady} from './fonts';
import {placeCharacters} from './layout';
import {Grade, Hook, Overlays, Subtitles} from './overlays/Overlays';
import {CameraRig} from './scene/CameraRig';
import {Characters} from './scene/Characters';
import {Laptop} from './scene/Laptop';
import {LOCATIONS} from './scene/locations';
import {useSceneFrame} from './time';
import type {ScreenState, SkitProps} from './types';

const currentScreen = (screens: readonly ScreenState[], frame: number) =>
  screens.reduce<ScreenState | undefined>((found, s) => (frame >= s.start ? s : found), undefined);

export const Skit = (props: SkitProps) => {
  const frame = useSceneFrame();
  const {width, height} = useVideoConfig();
  const placed = useMemo(() => placeCharacters(props.characters), [props.characters]);
  const Location = LOCATIONS[props.location];
  const fontReady = useFontReady();
  if (!fontReady) return null;
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      <ThreeCanvas width={width} height={height} shadows gl={{antialias: true}}>
        <Location />
        <Laptop screen={currentScreen(props.screens, frame)} frame={frame} />
        <Characters placed={placed} beats={props.beats} frame={frame} />
        <CameraRig
          shots={props.shots}
          placed={placed}
          frame={frame}
          total={props.durationInFrames}
          light={props.light}
          location={props.location}
        />
      </ThreeCanvas>
      <Grade />
      <Overlays overlays={props.overlays} />
      <Hook text={props.hook.text} end={props.hook.end} />
      <Subtitles chunks={props.subtitles} />
    </AbsoluteFill>
  );
};
