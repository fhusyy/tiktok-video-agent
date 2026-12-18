// Полный рендер видео без звука: node scripts/render.mjs <config.json>
// config: {"bundle": "<папка сборки>", "props": "<props.json>", "out": "<video.mp4>"}
// В stdout идут строки «progress 0.42» — по ним агент показывает, сколько готово.
import {readFile} from 'node:fs/promises';
import {renderMedia, selectComposition} from '@remotion/renderer';

const CRF = 17;
const config = JSON.parse(await readFile(process.argv[2], 'utf-8'));
const inputProps = JSON.parse(await readFile(config.props, 'utf-8'));
const common = {serveUrl: config.bundle, inputProps, chromiumOptions: {gl: 'angle'}};

const composition = await selectComposition({...common, id: inputProps.style === 'story' ? 'Story' : 'Skit'});
await renderMedia({
  ...common,
  composition,
  codec: 'h264',
  crf: CRF,
  muted: true,
  overwrite: true,
  outputLocation: config.out,
  onProgress: ({progress}) => console.log(`progress ${progress.toFixed(3)}`),
});
