"""Озвучка через ElevenLabs: живее Edge TTS, но нужен ключ и есть месячный лимит символов.

Голоса берутся из стандартных голосов аккаунта, а не из зашитого списка: сервис время от времени их меняет.
Любой отказ (ключ, лимит, сеть) — исключение Unavailable: вызывающий код озвучивает весь ролик через Edge TTS."""
from __future__ import annotations

import base64
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from ..config import settings
from ..log import log
from .base import http
from .tts import Word

API = "https://api.elevenlabs.io"
PARALLEL = 2  # столько одновременных запросов даёт бесплатный тариф
SPEED_MIN, SPEED_MAX = 0.7, 1.2

# Пол и любимые голоса роли по порядку. Нет любимого — берётся любой свободный того же пола
ROLES = {
    "male": ("male", ["Brian", "Chris", "Will"]),
    "deep": ("male", ["Bill", "Adam", "Daniel"]),
    "female": ("female", ["Sarah", "Alice"]),
    "cute": ("female", ["Jessica", "Laura"]),
    "robot": ("male", ["Eric", "Roger"]),
    "woman": ("female", ["Matilda", "Lily"]),
    "narrator": ("male", ["George", "Daniel"]),
    "boy": ("male", ["Liam", "Will"]),
}
PITCH = {"cute": 1.12, "boy": 1.12}  # маскот и мальчик выше взрослого; скорость речи при этом не меняется
# Эмоция: стабильность (ниже — живее), выразительность, скорость
MOODS = {
    "neutral": (0.55, 0.0, 1.0), "happy": (0.35, 0.35, 1.05), "angry": (0.3, 0.5, 1.07), "sad": (0.45, 0.3, 0.9),
    "surprised": (0.3, 0.45, 1.05), "suspicious": (0.45, 0.25, 0.93), "whisper": (0.5, 0.1, 0.93),
}


class Unavailable(RuntimeError):
    """ElevenLabs сейчас озвучить не может."""


@dataclass(frozen=True)
class Line:
    text: str
    out: Path
    voice: str
    role: str = "narrator"
    emotion: str = "neutral"

    @property
    def key(self) -> str:
        """Отпечаток реплики: при тех же данных готовая запись берётся без новой траты символов."""
        return "|".join(("eleven", settings.eleven_model, self.text, self.voice, str(PITCH.get(self.role, 1)),
                         *map(str, MOODS[self.emotion])))


_down = False


def available() -> bool:
    return bool(settings.eleven_api_key) and not _down


def give_up(reason: Exception) -> None:
    """До конца запуска ElevenLabs больше не трогаем."""
    global _down
    _down = True
    log(f"ElevenLabs не сработал ({reason}). Весь ролик озвучит Edge TTS")


def _request(method: str, path: str, **kw):
    if not settings.eleven_api_key.startswith("sk_"):
        raise Unavailable("в ELEVENLABS_API_KEY не ключ: он начинается с sk_ и виден только при создании, рядом на сайте его ID")
    try:
        return http(method, API + path, headers={"xi-api-key": settings.eleven_api_key}, timeout=90, **kw).json()
    except (RuntimeError, ValueError) as e:
        text = str(e)
        if "401" in text:
            text = "ключ не подошёл или закончился лимит символов"
        elif "402" in text:
            text = "этот голос недоступен на вашем тарифе"
        raise Unavailable(text) from e


@lru_cache(maxsize=1)
def _catalog() -> list[dict]:
    found = _request("GET", "/v2/voices", params={"voice_type": "default", "page_size": 100})["voices"]
    return [{"id": v["voice_id"], "name": v["name"], "gender": (v.get("labels") or {}).get("gender", "")} for v in found]


def cast(roles: set[str]) -> dict[str, str]:
    """Голос каждой роли. Порядок раздачи всегда один, поэтому голос роли не меняется от ролика к ролику."""
    catalog = sorted(_catalog(), key=lambda v: v["name"])
    out: dict[str, str] = {}
    for role, (gender, names) in ROLES.items():
        free = [v for v in catalog if v["id"] not in out.values()]
        liked = [v for name in names for v in free if re.match(rf"{name}\b", v["name"])]
        same = [v for v in free if v["gender"] == gender]
        choice = next(iter([*liked, *same, *free]), None)
        if choice:
            out[role] = choice["id"]
    if missing := roles - out.keys():
        raise Unavailable(f"не хватило голосов для ролей: {', '.join(sorted(missing))}")
    return {role: out[role] for role in roles}


def words_of(alignment: dict) -> list[Word]:
    """Тайминги букв → тайминги слов, с тем же делением на слова, что у Edge TTS."""
    chars = alignment["characters"]
    starts, ends = alignment["character_start_times_seconds"], alignment["character_end_times_seconds"]
    owner = [i for i, c in enumerate(chars) for _ in c]  # символ ответа может состоять из нескольких букв
    return [Word(starts[owner[m.start()]], ends[owner[m.end() - 1]], m[0])
            for m in re.finditer(r"\w+(?:-\w+)*", "".join(chars))]


def _speak(line: Line) -> list[Word]:
    stability, style, speed = MOODS[line.emotion]
    body = {"text": line.text, "model_id": settings.eleven_model,
            "voice_settings": {"stability": stability, "similarity_boost": 0.75, "style": style,
                               "speed": min(SPEED_MAX, max(SPEED_MIN, speed))}}
    reply = _request("POST", f"/v1/text-to-speech/{line.voice}/with-timestamps", json=body)
    words = words_of(reply["alignment"]) if reply.get("alignment") else []
    if not reply.get("audio_base64") or not words:
        raise Unavailable("сервис вернул пустую запись")
    line.out.write_bytes(base64.b64decode(reply["audio_base64"]))
    if pitch := PITCH.get(line.role):
        _raise_pitch(line.out, pitch)
    return words


def _raise_pitch(mp3: Path, factor: float) -> None:
    tmp = mp3.with_suffix(".pitch.mp3")
    subprocess.run([settings.ffmpeg, "-y", "-loglevel", "error", "-i", str(mp3), "-af",
                    f"aresample=44100,asetrate={round(44100 * factor)},aresample=44100,atempo={1 / factor:.5f}",
                    "-b:a", "128k", str(tmp)], check=True, timeout=60)
    tmp.replace(mp3)


def speak_lines(lines: list[Line], done=None) -> list[list[Word]]:
    """done(номер, слова) вызывается после каждой реплики: оплаченная символами запись не пропадёт при сбое другой."""
    def one(item: tuple[int, Line]) -> list[Word]:
        words = _speak(item[1])
        if done:
            done(item[0], words)
        return words

    with ThreadPoolExecutor(PARALLEL) as pool:
        futures = [pool.submit(one, item) for item in enumerate(lines)]
        try:
            return [f.result() for f in futures]
        except Unavailable:
            for f in futures:
                f.cancel()
            raise
