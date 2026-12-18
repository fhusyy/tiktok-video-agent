// Быстрые стоп-кадры для самопроверки: node scripts/frames.mjs <config.json>
// config: {"bundle": "<папка сборки>", "props": "<props.json>", "frames": [0, 30], "out": "<папка>"}
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';

const STILL_SCALE = 0.5;
const SCENE_FPS = 30; // номера кадров в config — в кадрах сцены
const config = JSON.parse(await readFile(process.argv[2], 'utf-8'));
const inputProps = JSON.parse(await readFile(config.props, 'utf-8'));
const chromiumOptions = {gl: 'angle'};

const browser = await openBrowser('chrome', {chromiumOptions});
try {
  const common = {serveUrl: config.bundle, inputProps, puppeteerInstance: browser, chromiumOptions};
  const composition = await selectComposition({...common, id: inputProps.style === 'story' ? 'Story' : 'Skit'});
  for (const frame of config.frames) {
    const output = path.join(config.out, `frame_${String(frame).padStart(5, '0')}.png`);
    await renderStill({...common, composition, frame: Math.round((frame * composition.fps) / SCENE_FPS), output, scale: STILL_SCALE, overwrite: true});
  }
} finally {
  await browser.close({silent: true});
}
