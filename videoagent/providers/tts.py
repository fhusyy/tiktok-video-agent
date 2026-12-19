"""Озвучка через Edge TTS (бесплатно, нейроголоса Microsoft) с таймингами каждого слова для субтитров."""
from __future__ import annotations

import asyncio
import subprocess
from dataclasses import dataclass
from pathlib import Path

import edge_tts

from ..config import settings
from ..log import log

# Русские голоса Edge TTS временами подолгу не отвечают, многоязычные в это время работают: ими и подменяем
BACKUP = {
    "ru-RU-DmitryNeural": ["en-US-AndrewMultilingualNeural", "en-AU-WilliamMultilingualNeural"],
    "ru-RU-SvetlanaNeural": ["en-US-EmmaMultilingualNeural", "pt-BR-ThalitaMultilingualNeural"],
}
DOWN: set[str] = set()  # голоса, отказавшие в этом запуске: до его конца сразу берём запасной


@dataclass
class Word:
    start: float
    end: float
    text: str


@dataclass
class Line:
    text: str
    out: Path
    voice: str
    rate: str = "+0%"
    pitch: str = "+0Hz"


async def _speak(line: Line) -> list[Word]:
    words: list[Word] = []
    comm = edge_tts.Communicate(line.text, line.voice, rate=line.rate, pitch=line.pitch, boundary="WordBoundary")
    with open(line.out, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7
                words.append(Word(start, start + chunk["duration"] / 1e7, chunk["text"]))
    return words


def _speed_up(line: Line, words: list[Word], rate: str) -> list[Word]:
    """Ускоряет готовую запись сами, когда сервис не берёт скорость в запросе, и сдвигает тайминги слов."""
    factor = 1 + int(rate.rstrip("%")) / 100
    if abs(factor - 1) < 0.01:
        return words
    tmp = line.out.with_suffix(".tempo.mp3")
    subprocess.run([settings.ffmpeg, "-y", "-loglevel", "error", "-i", str(line.out), "-filter:a", f"atempo={factor:.3f}", str(tmp)], check=True)
    tmp.replace(line.out)
    return [Word(w.start / factor, w.end / factor, w.text) for w in words]


def _tries(line: Line) -> list[tuple[Line, bool]]:
    """Порядок попыток: как задано; обычная скорость с ускорением у нас (бывает, голос не берёт скорость); запасной голос."""
    plain = Line(line.text, line.out, line.voice)
    tries = [] if line.voice in DOWN else [(line, False), (line, False), (plain, True), (line, False)]
    for voice in BACKUP.get(line.voice, []):
        tries += [(Line(line.text, line.out, voice, line.rate, line.pitch), False)] * 2
    return tries


async def _speak_retry(line: Line, sem: asyncio.Semaphore) -> tuple[list[Word], str]:
    async with sem:
        # Edge TTS время от времени рвёт соединение до первого аудио — обычно это лечится повтором
        tries = _tries(line)
        for attempt, (variant, speed_up) in enumerate(tries):
            try:
                words = await _speak(variant)
                if line.out.stat().st_size > 0:
                    if variant.voice != line.voice:
                        DOWN.add(line.voice)
                        log(f"Голос {line.voice} не отвечает, реплику «{line.text[:40]}» озвучил запасной {variant.voice}")
                    if speed_up:
                        words = await asyncio.to_thread(_speed_up, line, words, line.rate)
                    return words, variant.voice
            except Exception as e:
                if attempt == len(tries) - 1:
                    raise RuntimeError("Сервис голосов Microsoft сейчас не отвечает. Попробуйте ещё раз через несколько минут.") from e
            await asyncio.sleep(min(1.5 * (attempt + 1), 5))
    raise RuntimeError("Сервис голосов Microsoft вернул пустую запись. Попробуйте ещё раз.")


def speak_lines(lines: list[Line], done=None) -> list[list[Word]]:
    """Все реплики озвучиваются параллельно: один запрос к Edge TTS идёт ~10 с.
    done(номер, слова, голос) вызывается сразу после каждой реплики, чтобы сбой одной не выбросил остальные;
    голос отличается от заданного, если сработал запасной."""

    async def one(i: int, line: Line, sem: asyncio.Semaphore) -> list[Word]:
        words, voice = await _speak_retry(line, sem)
        if done:
            done(i, words, voice)
        return words

    async def run():
        sem = asyncio.Semaphore(4)
        return await asyncio.gather(*(one(i, line, sem) for i, line in enumerate(lines)))

    return asyncio.run(run())


def speak_many(items: list[tuple[str, Path]], language: str) -> list[list[Word]]:
    """Закадровый голос документалки: один диктор на все реплики."""
    from . import eleven  # здесь, а не сверху: eleven сам берёт из этого модуля Word

    if eleven.available():
        try:
            voice = eleven.cast({"narrator"})["narrator"]
            return eleven.speak_lines([eleven.Line(text, out, voice) for text, out in items])
        except eleven.Unavailable as e:
            eleven.give_up(e)
    voice = settings.default_voice_ru if language == "ru" else settings.default_voice_en
    return speak_lines([Line(text, out, voice, settings.voice_rate) for text, out in items])
