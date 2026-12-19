"""Голоса персонажей: какой диктор играет роль, как эмоция меняет интонацию и как обрабатывается звук.

Выбор диктора для роли можно переопределить (страница «Голоса») — он хранится в voices.json в корне проекта."""
from __future__ import annotations

import json
from dataclasses import dataclass

from .config import ROOT

OVERRIDES_FILE = ROOT / "voices.json"

# Дикторы Edge TTS, которые читают по-русски. Multilingual — новое поколение, они же читают и по-английски
CATALOG = {
    "en-US-BrianMultilingualNeural": "Брайан — мужской, разговорный",
    "en-US-AndrewMultilingualNeural": "Эндрю — мужской, тёплый",
    "en-AU-WilliamMultilingualNeural": "Уильям — мужской, низкий",
    "ko-KR-HyunsuMultilingualNeural": "Хёнсу — мужской, спокойный",
    "ru-RU-DmitryNeural": "Дмитрий — мужской, дикторский",
    "en-US-AvaMultilingualNeural": "Ава — женский, высокий",
    "en-US-EmmaMultilingualNeural": "Эмма — женский, живой",
    "pt-BR-ThalitaMultilingualNeural": "Талита — женский, бодрый",
    "ru-RU-SvetlanaNeural": "Светлана — женский, дикторский",
}


@dataclass(frozen=True)
class Role:
    title: str
    voice: str
    rate: int = 0    # %
    pitch: int = 0   # Гц
    fx: str = ""     # дополнительный фильтр FFmpeg


ROLES = {
    # Герой говорит спокойно и чуть ниже: невозмутимая подача, как у рассказчиков анимационных историй
    "male": Role("Парень", "en-US-BrianMultilingualNeural", rate=2, pitch=-3),
    "boy": Role("Мальчик", "en-US-EmmaMultilingualNeural", rate=4, pitch=18),
    "deep": Role("Низкий голос", "en-AU-WilliamMultilingualNeural", rate=2, pitch=-4),
    "female": Role("Девушка", "en-US-EmmaMultilingualNeural", rate=6),
    "cute": Role("Маскот", "en-US-AvaMultilingualNeural", rate=6, pitch=26),
    "robot": Role("Робот", "en-US-AndrewMultilingualNeural", rate=6, pitch=4,
                  fx="aecho=0.85:0.85:6|13:0.3|0.16,highpass=f=170,"),
    "woman": Role("Взрослая женщина", "ru-RU-SvetlanaNeural", rate=6, pitch=-6),
    "narrator": Role("Рассказчик", "ru-RU-DmitryNeural", rate=22),
}
# Дмитрий и Светлана знают только русский: для английского ролика роль берёт другого диктора
NOT_RUSSIAN = {"woman": "en-US-EmmaMultilingualNeural", "narrator": "en-US-AndrewMultilingualNeural"}

# Интонация по эмоции: прибавка к скорости (%), к высоте (Гц), к громкости (дБ).
# Разница заметная: злость быстрее и громче, грусть медленнее и ниже, удивление выше
MOODS = {
    "neutral": (0, 0, 0.0), "happy": (8, 14, 1.0), "angry": (12, -4, 2.5), "sad": (-14, -10, -1.5),
    "surprised": (10, 22, 1.5), "suspicious": (-10, -6, -0.5), "whisper": (-10, 0, -4.0),
}

# В русском ролике роли людей читают родные русские дикторы: у многоязычных бывает лёгкий акцент.
# Маскоты остаются многоязычными: им лёгкая «нездешность» только к лицу
RU_NATIVE = {"male": "ru-RU-DmitryNeural", "female": "ru-RU-SvetlanaNeural"}

# Чистка под телефонный динамик: гул вниз, «бубнёж» тише, разборчивость выше, громкость ровнее, чуть-чуть комнаты
STUDIO_FX = ("highpass=f=85,equalizer=f=260:t=q:w=1:g=-2.5,equalizer=f=3400:t=q:w=1.1:g=3,"
             "acompressor=threshold=-22dB:ratio=3:attack=6:release=110,aecho=0.92:0.9:19|31:0.07|0.045")
# Шёпот: фазы спектра перемешиваются, и голос теряет тон, но остаётся разборчивым
WHISPER_FX = ("afftfilt=real='hypot(re,im)*cos((random(0)*2-1)*2*3.14)':"
              "imag='hypot(re,im)*sin((random(1)*2-1)*2*3.14)':win_size=512:overlap=0.8,highpass=f=300,")


def overrides() -> dict[str, str]:
    if not OVERRIDES_FILE.exists():
        return {}
    saved = json.loads(OVERRIDES_FILE.read_text("utf-8"))
    return {role: v for role, v in saved.items() if role in ROLES and v in CATALOG}


def choose(role: str, voice: str) -> None:
    if role not in ROLES or voice not in CATALOG:
        raise ValueError("нет такой роли или голоса")
    chosen = {**overrides(), role: voice}
    OVERRIDES_FILE.write_text(json.dumps(chosen, ensure_ascii=False, indent=2), "utf-8")


def voice_for(role: str, language: str) -> str:
    chosen = overrides().get(role)
    voice = chosen or (RU_NATIVE.get(role) if language == "ru" else None) or ROLES[role].voice
    return NOT_RUSSIAN.get(role, ROLES[role].voice) if language != "ru" and voice.startswith("ru-") else voice


def cast(roles: set[str], language: str) -> dict[str, str]:
    """Дикторы для всех ролей ролика. Если родной диктор уже занят (рассказчик тоже Дмитрий),
    роль получает своего штатного диктора: два персонажа одним голосом путают зрителя."""
    out: dict[str, str] = {}
    # сначала роли, выбранные вручную, и рассказчик: их голос не меняется
    for role in sorted(roles, key=lambda r: (r not in overrides() and r != "narrator", r)):
        voice = voice_for(role, language)
        if voice in out.values() and role not in overrides():
            voice = ROLES[role].voice
        out[role] = voice
    return out


def prosody(role: str, emotion: str) -> tuple[str, str]:
    """Скорость и высота для Edge TTS с учётом эмоции."""
    rate, pitch, _ = MOODS[emotion]
    return f"{ROLES[role].rate + rate:+d}%", f"{ROLES[role].pitch + pitch:+d}Hz"


def effects(role: str, emotion: str) -> str:
    return ROLES[role].fx + (WHISPER_FX if emotion == "whisper" else "") + STUDIO_FX


def gain(emotion: str) -> float:
    return MOODS[emotion][2]
