"""Звуковые эффекты, синтезированные на лету (без библиотек и авторских прав):
вжух на склейках, поп для наклеек и эмодзи, «боинг» для прыжка, ошибка, клики клавиатуры,
звоночек и падение для шкал, цифровой сбой."""
from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

SR = 48000


def _write(path: Path, x: np.ndarray) -> Path:
    x = x / (np.max(np.abs(x)) + 1e-9) * 0.9
    data = (np.stack([x, x], axis=1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())
    return path


def _t(seconds: float) -> np.ndarray:
    return np.arange(int(seconds * SR)) / SR


def whoosh(rng) -> np.ndarray:
    t = _t(0.45)
    noise = rng.standard_normal(len(t))
    env = np.sin(np.pi * t / t[-1]) ** 2
    # «полосовой» фильтр, центр которого едет вверх: скользящее среднее с убывающим окном
    out = np.zeros_like(noise)
    for i, k in enumerate(np.linspace(40, 6, 8).astype(int)):
        seg = slice(i * len(t) // 8, (i + 1) * len(t) // 8)
        out[seg] = np.convolve(noise, np.ones(k) / k, mode="same")[seg]
    return out * env


def pop(rng) -> np.ndarray:
    t = _t(0.12)
    f = 900 * np.exp(-t * 25) + 300
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 35)


def boing(rng) -> np.ndarray:
    t = _t(0.5)
    f = 180 + 120 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 4)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)


def error(rng) -> np.ndarray:
    t = _t(0.42)
    tone = np.sign(np.sin(2 * np.pi * 140 * t)) * 0.5 + np.sin(2 * np.pi * 280 * t) * 0.3
    gate = (np.sin(2 * np.pi * 7 * t) > 0).astype(float)
    return tone * gate * np.exp(-t * 3)


def click(rng) -> np.ndarray:
    t = _t(0.03)
    return rng.standard_normal(len(t)) * np.exp(-t * 300)


def ding(rng) -> np.ndarray:
    t = _t(0.7)
    second = np.where(t > 0.09, np.sin(2 * np.pi * 1760 * t) * np.exp(-(t - 0.09) * 9), 0)
    return np.sin(2 * np.pi * 1318.5 * t) * np.exp(-t * 11) * 0.7 + second


def drop(rng) -> np.ndarray:
    t = _t(0.4)
    f = 520 * np.exp(-t * 5) + 70
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)


def glitch(rng) -> np.ndarray:
    t = _t(0.45)
    step = (t * 38).astype(int)
    f = rng.uniform(180, 2400, step.max() + 1)[step]
    gate = (rng.random(step.max() + 1) > 0.35)[step]
    return np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * gate * 0.6 * np.exp(-t * 3)


SOUNDS = {"whoosh": whoosh, "pop": pop, "boing": boing, "error": error, "click": click,
          "ding": ding, "drop": drop, "glitch": glitch}


def render_all(out_dir: Path) -> dict[str, Path]:
    rng = np.random.default_rng(42)
    return {name: _write(out_dir / f"sfx_{name}.wav", fn(rng)) for name, fn in SOUNDS.items()}
