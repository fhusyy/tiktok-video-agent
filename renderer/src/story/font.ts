import {loadFont} from '@remotion/google-fonts/Rubik';

// Rubik с кириллицей: скруглённый жирный шрифт под мультяшную рисовку. SVG-текст перерисовывается каждый кадр,
// а рендер сам ждёт загрузки шрифта (loadFont ставит delayRender)
const font = loadFont('normal', {weights: ['500', '700', '800', '900'], subsets: ['cyrillic', 'latin']});
export const FONT = font.fontFamily;
