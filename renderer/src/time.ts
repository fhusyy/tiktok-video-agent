import {useCurrentFrame, useVideoConfig} from 'remotion';

// Сцена живёт по своим часам: 30 кадров в секунду. Видео может идти в 60 к/с, тогда номер кадра сцены дробный,
// и движение считается для промежуточных моментов, а не повторяется.
export const SCENE_FPS = 30;

export const useSceneFrame = (): number => {
  const {fps} = useVideoConfig();
  return (useCurrentFrame() * SCENE_FPS) / fps;
};
