"""Фоновая музыка: свои треки из assets/music (имя файла с настроением, напр. epic_01.mp3),
иначе — процедурный эмбиент-пэд, сгенерированный на лету (без авторских прав)."""
from __future__ import annotations

import random
import wave
from pathlib import Path

import numpy as np

from ..config import settings

SR = 44100
AUDIO_EXT = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}

# Аккорды (полутоны от тоники), тоника, темп
MOODS = {
    "mysterious": ([[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [-5, -1, 2, 7]], 45, 0),   # Am-F-G-Em
    "dark":       ([[0, 3, 7], [1, 5, 8], [-2, 3, 7], [0, 3, 6]], 40, 0),
    "epic":       ([[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], 43, 90),
    "calm":       ([[0, 4, 7, 11], [5, 9, 12, 16], [-3, 0, 4, 7], [2, 5, 9, 12]], 48, 0),
    "upbeat":     ([[0, 4, 7], [7, 11, 14], [-3, 0, 4], [5, 9, 12]], 48, 112),
    "emotional":  ([[-3, 0, 4], [5, 9, 12], [0, 4, 7], [7, 11, 14]], 48, 0),
}


def _midi_hz(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12)


def _pad(freq: float, n: int, rng) -> np.ndarray:
    t = np.arange(n) / SR
    out = np.zeros(n)
    for detune in (-0.12, 0.0, 0.11):  # три слегка расстроенных голоса — «хорус»
        f = freq * 2 ** (detune / 12)
        phase = rng.random() * 2 * np.pi
        out += np.sin(2 * np.pi * f * t + phase) + 0.25 * np.sin(4 * np.pi * f * t + phase) \
            + 0.08 * np.sin(6 * np.pi * f * t)
    return out / 3


def _lowpass(x: np.ndarray, k: int = 24) -> np.ndarray:
    return np.convolve(x, np.ones(k) / k, mode="same")


def procedural(mood: str, seconds: float, out: Path, seed: int = 0) -> None:
    rng = np.random.default_rng(seed)
    chords, root, bpm = MOODS.get(mood, MOODS["mysterious"])
    bar = 4.0 if not bpm else 4 * 60 / bpm * 2
    total = int((seconds + 2) * SR)
    mix = np.zeros(total)
    seg = int(bar * SR)
    fade = int(min(1.2, bar / 3) * SR)
    env = np.ones(seg + fade)
    env[:fade] = np.linspace(0, 1, fade)
    env[-fade:] = np.linspace(1, 0, fade)
    i = 0
    pos = 0
    while pos < total:
        chord = chords[i % len(chords)]
        n = min(seg + fade, total - pos)
        block = sum(_pad(_midi_hz(root + 12 + c), n, rng) for c in chord)
        block += 0.8 * _pad(_midi_hz(root + chord[0]), n, rng)  # бас
        mix[pos:pos + n] += block * env[:n]
        pos += seg
        i += 1
    mix = _lowpass(mix)
    if bpm:  # мягкий пульс «бочки» для энергичных настроений
        beat = int(60 / bpm * SR)
        kick_len = int(0.25 * SR)
        tk = np.arange(kick_len) / SR
        kick = np.sin(2 * np.pi * (50 + 60 * np.exp(-tk * 30)) * tk) * np.exp(-tk * 12)
        for b in range(0, total - kick_len, beat):
            mix[b:b + kick_len] += kick * 2.5
    t = np.arange(total) / SR
    mix *= 0.85 + 0.15 * np.sin(2 * np.pi * 0.07 * t)  # медленное «дыхание»
    mix /= np.max(np.abs(mix)) + 1e-9
    stereo = np.stack([mix, np.roll(mix, int(0.012 * SR))], axis=1)
    data = (stereo * 0.8 * 32767).astype("<i2")
    with wave.open(str(out), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def pick_music(mood: str, seconds: float, out_dir: Path) -> tuple[Path, str]:
    tracks = [p for p in settings.music_dir.glob("*") if p.suffix.lower() in AUDIO_EXT] \
        if settings.music_dir.exists() else []
    matching = [p for p in tracks if mood in p.stem.lower()]
    if matching or tracks:
        track = random.choice(matching or tracks)
        return track, f"library:{track.name}"
    out = out_dir / "music.wav"
    procedural(mood, seconds, out, seed=random.randint(0, 10**6))
    return out, f"procedural:{mood}"
