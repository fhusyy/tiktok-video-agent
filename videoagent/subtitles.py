"""Субтитры в стиле TikTok (ASS): по 2-3 слова, текущее слово подсвечено и «подпрыгивает»,
плюс крупный крючок в начале и надписи-плашки на сценах."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from .config import settings
from .providers.tts import Word

YELLOW = "&H0000E5FF"
WHITE = "&H00FFFFFF"
BLACK = "&H00000000"


@dataclass
class Overlay:
    start: float
    end: float
    text: str


def _ts(t: float) -> str:
    t = max(t, 0)
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def _clean(s: str) -> str:
    return s.replace("{", "(").replace("}", ")").replace("\\", "/").replace("\n", " ")


def _chunks(words: list[Word], max_words: int = 3, max_chars: int = 18) -> list[list[Word]]:
    out: list[list[Word]] = []
    cur: list[Word] = []
    for w in words:
        gap = cur and w.start - cur[-1].end > 0.35
        too_long = cur and (len(cur) >= max_words or sum(len(x.text) + 1 for x in cur) + len(w.text) > max_chars)
        if cur and (gap or too_long):
            # не оставляем предлог/союз висеть в конце строки: «ВЕРСИИ В» → «В КОММЕНТАРИЯХ»
            carry = [cur.pop()] if not gap and len(cur) > 1 and len(cur[-1].text) <= 2 else []
            out.append(cur)
            cur = carry
        cur.append(w)
    if cur:
        out.append(cur)
    return out


def build_ass(words: list[Word], hook: Overlay | None, labels: list[Overlay], out: Path) -> None:
    W, H = settings.width, settings.height
    font = settings.font
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,{font},84,{WHITE},{WHITE},{BLACK},&H80000000,-1,0,0,0,100,100,0,0,1,7,3,2,90,90,560,1
Style: Hook,{font},92,{BLACK},{BLACK},{YELLOW},&H00000000,-1,0,0,0,100,100,0,0,3,22,0,8,110,110,330,1
Style: Label,{font},120,{YELLOW},{YELLOW},{BLACK},&H80000000,-1,0,0,0,100,100,0,0,1,9,4,8,90,90,380,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines: list[str] = []

    if hook:
        pop = r"{\fad(120,250)\fscx70\fscy70\t(0,180,\fscx105\fscy105)\t(180,300,\fscx100\fscy100)}"
        lines.append(f"Dialogue: 2,{_ts(hook.start)},{_ts(hook.end)},Hook,,0,0,0,,{pop}{_clean(hook.text).upper()}")

    for lb in labels:
        pop = r"{\fad(100,200)\fscx40\fscy40\t(0,200,\fscx110\fscy110)\t(200,320,\fscx100\fscy100)}"
        lines.append(f"Dialogue: 1,{_ts(lb.start)},{_ts(lb.end)},Label,,0,0,0,,{pop}{_clean(lb.text).upper()}")

    chunks = _chunks(words)
    for n, chunk in enumerate(chunks):
        chunk_end = chunk[-1].end + 0.15
        # строка гаснет не позже начала следующей: тайминги Edge TTS бывают внахлёст, и две строки ложились друг на друга
        if n + 1 < len(chunks):
            chunk_end = min(chunk_end, chunks[n + 1][0].start)
        for i, w in enumerate(chunk):
            start = w.start
            end = chunk[i + 1].start if i + 1 < len(chunk) else chunk_end
            parts = []
            for j, x in enumerate(chunk):
                t = _clean(x.text).upper()
                if j == i:
                    parts.append(r"{\c" + YELLOW + r"\fscx112\fscy112\t(0,90,\fscx100\fscy100)}" + t
                                 + r"{\c" + WHITE + r"\fscx100\fscy100}")
                else:
                    parts.append(t)
            lines.append(f"Dialogue: 0,{_ts(start)},{_ts(end)},Sub,,0,0,0,,{' '.join(parts)}")

    out.write_text(header + "\n".join(lines) + "\n", encoding="utf-8-sig")
