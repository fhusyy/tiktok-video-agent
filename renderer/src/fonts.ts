import {loadFont} from '@remotion/google-fonts/Montserrat';
import {useEffect, useState} from 'react';
import {useDelayRender} from 'remotion';

// Montserrat с кириллицей: подписи, субтитры, интерфейс на экране ноутбука
const font = loadFont('normal', {weights: ['500', '600', '700', '800'], subsets: ['cyrillic', 'latin']});
export const FONT = font.fontFamily;

// Надписи на холстах рисуются один раз, поэтому сцена собирается только после загрузки шрифта:
// иначе первый кадр каждой вкладки рендера получит запасной шрифт с засечками
export const useFontReady = (): boolean => {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Жду шрифт'));
  useEffect(() => {
    font.waitUntilDone().then(() => setReady(true), cancelRender);
  }, [cancelRender]);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle, continueRender]);
  return ready;
};
