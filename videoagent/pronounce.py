"""Произношение для озвучки: текст на экране остаётся как написан, а диктору уходит текст «как говорить».

Edge TTS читает латиницу в русской фразе по буквам или с чужим ударением, время «03:12» — как «ноль три двенадцать»,
а тире и многоточие — то паузой, то никак. Здесь всё это переписывается заранее."""
from __future__ import annotations

import re

from .providers import tts

# Слова, которые русский диктор произносит неправильно. Ключ — без учёта регистра
SAY_RU = {
    "tiktok": "тикток", "тикток": "тикток", "youtube": "ютуб", "instagram": "инстаграм", "telegram": "телеграм",
    "discord": "дискорд", "google": "гугл", "netflix": "нетфликс", "steam": "стим", "minecraft": "майнкрафт",
    "zoom": "зум", "excel": "эксель", "windows": "виндоус", "linux": "линукс", "mac": "мак", "iphone": "айфон",
    "android": "андроид", "wi-fi": "вай-фай", "wifi": "вай-фай", "remotion": "римоушн", "three.js": "сри-джей-эс",
    "react": "риакт", "python": "пайтон", "javascript": "джаваскрипт", "github": "гитхаб", "claude": "клод",
    "chatgpt": "чат-джи-пи-ти", "gpt": "джи-пи-ти", "openai": "оупен-эй-ай", "arduino": "ардуино",
    "ai": "эй-ай", "ии": "и-и", "api": "эй-пи-ай", "it": "ай-ти", "usb": "ю-эс-би", "pc": "пи-си", "ok": "окей",
    "hr": "эйч-ар", "ceo": "си-и-оу", "ui": "ю-ай", "ux": "ю-икс", "pdf": "пи-ди-эф", "vpn": "ви-пи-эн",
    "deadline": "дедлайн", "fyp": "эф-вай-пи", "lol": "лол", "wow": "вау", "bug": "баг", "frontend": "фронтенд",
    "backend": "бэкенд", "c++": "си-плюс-плюс", "node.js": "ноуд-джей-эс", "email": "имейл", "e-mail": "имейл",
}

UNITS = ["ноль", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять",
         "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать", "шестнадцать", "семнадцать",
         "восемнадцать", "девятнадцать"]
TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят"]

TIME = re.compile(r"^(\d{1,2}):(\d{2})$")
EDGE = re.compile(r"^([«\"'(\[]*)(.*?)([.,!?…:;»\"')\]]*)$")
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F]")


def _number(n: int) -> str:
    return UNITS[n] if n < 20 else (TENS[n // 10] + (f" {UNITS[n % 10]}" if n % 10 else ""))


def _time(h: int, m: int) -> str:
    """03:12 → «три двенадцать», 09:00 → «девять ноль-ноль», 07:05 → «семь ноль пять»."""
    if m == 0:
        tail = "ноль-ноль"
    elif m < 10:
        tail = f"ноль {UNITS[m]}"
    else:
        tail = _number(m)
    return f"{_number(h)} {tail}"


def say_word(token: str, language: str = "ru") -> str:
    """Одно слово так, как его надо произнести. Знаки препинания по краям сохраняются: по ним диктор делает паузы."""
    lead, core, tail = EDGE.match(token).groups()
    if language != "ru" or not core:
        return token
    time = TIME.match(core)
    if time and int(time[1]) < 24 and int(time[2]) < 60:
        return f"{lead}{_time(int(time[1]), int(time[2]))}{tail}"
    spoken = SAY_RU.get(core.lower())
    if not spoken and "-" in core:  # «AI-агент» → «эй-ай-агент»: переводим знакомые части
        parts = [SAY_RU.get(part.lower(), part) for part in core.split("-")]
        spoken = "-".join(parts)
    return f"{lead}{spoken}{tail}" if spoken else token


def say(text: str, language: str = "ru") -> str:
    """Текст реплики для диктора."""
    text = EMOJI.sub("", text)
    text = re.sub(r"\s+[—–-]\s+", ", ", text)       # тире между словами — пауза, как запятая
    text = text.replace("…", "...")
    text = re.sub(r"([!?])[!?]+", lambda m: "?!" if "?" in m[0] and "!" in m[0] else m[1], text)
    return " ".join(say_word(t, language) for t in text.split())


def align(line: str, words: list[tts.Word], language: str = "ru") -> list[tts.Word] | None:
    """Время каждого слова исходной реплики по словам, которые произнёс диктор.
    «В 03:12 открыл TikTok»: диктор сказал 6 слов, на экране 4 — «03:12» получает время «три двенадцать».
    None, если сопоставить не удалось (сервис посчитал слова по-своему)."""
    tokens = line.split()
    counts = [len(re.findall(r"[\w]+(?:-[\w]+)*", say(t, language))) for t in tokens]
    if sum(counts) != len(words) or not words:
        return None
    out, at = [], 0
    for token, n in zip(tokens, counts):
        if n == 0:  # знак без слов («—»): держится вместе с предыдущим словом
            prev = out[-1] if out else words[0]
            out.append(tts.Word(prev.end, prev.end, token))
            continue
        out.append(tts.Word(words[at].start, words[at + n - 1].end, token))
        at += n
    return out
