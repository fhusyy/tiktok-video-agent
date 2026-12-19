"""Общая часть роликов, которые рисует код (3D-сценка и анимированная история):
озвучка реплик, громкость для «губ», рендер картинки, сведение звука и сборка final.mp4."""
from __future__ import annotations

import hashlib
import json
import subprocess
import time
import wave
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from . import editor, pronounce, stage, voices
from .config import settings
from .log import log, progress
from .pipeline import Job
from .providers import eleven, music, sfx, tts

FPS = 30                  # часы сцены: в этих кадрах считаются все тайминги (частота видео — settings.skit_fps)
SR = 48000
# громкость эффектов подобрана замером: пик каждого чуть ниже речи (VOICE_LEVEL), а не на 6-9 дБ выше, как было
SFX_VOLUME = {"click": 0.25, "whoosh": 0.48, "pop": 0.3, "boing": 0.24, "error": 0.24, "ding": 0.33, "drop": 0.24, "glitch": 0.16}
VOICE_LEVEL = -20.0       # громкость речи каждой реплики, дБ: персонажи не спорят, кто тише


@dataclass(frozen=True)
class Line:
    text: str
    role: str       # роль из voices.ROLES
    emotion: str    # настроение из voices.MOODS


def frames(seconds: float) -> int:
    return int(round(seconds * FPS))


def envelope(mp3: Path, seconds: float) -> list[float]:
    """Громкость голоса по кадрам (0..1) — для анимации «губ» и подпрыгиваний."""
    sr = 8000
    raw = subprocess.run([settings.ffmpeg, "-v", "error", "-i", str(mp3), "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype="<i2").astype(float) / 32768
    hop = sr // FPS
    n = frames(seconds)
    rms = np.array([np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2)) if i * hop < len(x) else 0.0 for i in range(n)])
    ref = np.percentile(rms[rms > 0], 90) if np.any(rms > 0) else 1.0
    env = np.clip(rms / (ref + 1e-9), 0, 1)
    env = np.convolve(env, [0.25, 0.5, 0.25], mode="same")
    return [round(float(v), 2) for v in env]


def _speak_eleven(job: Job, lines: dict[int, Line], language: str) -> dict[int, list[tts.Word]]:
    cast = eleven.cast({line.role for line in lines.values()})
    result: dict[int, list[tts.Word]] = {}
    todo: list[tuple[int, eleven.Line]] = []
    for i, line in lines.items():
        mp3, meta = job.p(f"line_{i:02d}.mp3"), job.p(f"line_{i:02d}.json")
        new = eleven.Line(pronounce.say(line.text, language), mp3, cast[line.role], line.role, line.emotion)
        saved = json.loads(meta.read_text("utf-8")) if meta.exists() and mp3.exists() else None
        if isinstance(saved, dict) and saved["key"] == new.key:
            result[i] = [tts.Word(**w) for w in saved["words"]]
        else:
            todo.append((i, new))
    if todo:
        log(f"Озвучиваю реплики через ElevenLabs: {len(todo)}, символов: {sum(len(x.text) for _, x in todo)}")
        progress(stage="voice")

        def save(n: int, words: list[tts.Word]) -> None:
            i, line = todo[n]
            meta = {"key": line.key, "words": [w.__dict__ for w in words]}
            job.p(f"line_{i:02d}.json").write_text(json.dumps(meta, ensure_ascii=False), "utf-8")
            result[i] = words

        eleven.speak_lines([line for _, line in todo], save)
    return result


def speak(job: Job, lines: dict[int, Line], language: str) -> dict[int, list[tts.Word]]:
    """ElevenLabs, если есть ключ; при отказе весь ролик целиком читает Edge TTS, чтобы голоса не менялись посередине."""
    if eleven.available() and lines:
        try:
            return _speak_eleven(job, lines, language)
        except eleven.Unavailable as e:
            eleven.give_up(e)
    return _speak_edge(job, lines, language)


def _speak_edge(job: Job, lines: dict[int, Line], language: str) -> dict[int, list[tts.Word]]:
    """Озвучивает новые и изменённые реплики: рядом с каждым mp3 лежит отпечаток текста и голоса."""
    result: dict[int, list[tts.Word]] = {}
    todo: list[tuple[int, str, tts.Line]] = []
    cast = voices.cast({line.role for line in lines.values()}, language)
    for i, line in lines.items():
        voice = cast[line.role]
        rate, pitch = voices.prosody(line.role, line.emotion)
        spoken = pronounce.say(line.text, language)
        key = "|".join((spoken, voice, rate, pitch))
        mp3, meta = job.p(f"line_{i:02d}.mp3"), job.p(f"line_{i:02d}.json")
        saved = json.loads(meta.read_text("utf-8")) if meta.exists() and mp3.exists() else None
        if isinstance(saved, dict) and saved["key"] in (key, *([f"{key}|запасной"] if voice in tts.DOWN else [])):
            result[i] = [tts.Word(**w) for w in saved["words"]]
        else:
            todo.append((i, key, tts.Line(spoken, mp3, voice, rate, pitch)))
    if todo:
        log(f"Озвучиваю реплики: {len(todo)}")
        progress(stage="voice")
        def save(n: int, words: list[tts.Word], used: str) -> None:
            i, key, line = todo[n]
            if used != line.voice:
                key += "|запасной"  # в следующий запуск попробуем штатный голос снова, чтобы голос роли не скакал
            meta = {"key": key, "words": [w.__dict__ for w in words]}
            job.p(f"line_{i:02d}.json").write_text(json.dumps(meta, ensure_ascii=False), "utf-8")
            result[i] = words

        tts.speak_lines([line for *_, line in todo], save)
    return result


def render_video(job: Job, props: dict) -> None:
    """Рендерит video.mp4, если изменились данные ролика или код сцены; иначе оставляет готовый."""
    data = json.dumps(props, ensure_ascii=False)
    key = hashlib.sha256((stage.source_key() + data).encode()).hexdigest()[:16]
    if job.p("video.mp4").exists() and job.state.get("video_key") == key:
        log("Видео не изменилось, беру готовое")
        return
    job.p("props.json").write_text(data, "utf-8")
    stage.video(job.p("props.json"), props["durationInFrames"] * settings.skit_fps // FPS, job.p("video.mp4"))
    job.state["video_key"] = key
    job.save()


def _pcm(src: Path, fx: str = "anull") -> np.ndarray:
    """Звуковой файл → стерео float32 на частоте SR, с фильтром FFmpeg."""
    raw = subprocess.run([settings.ffmpeg, "-v", "error", "-i", str(src), "-af", fx, "-f", "f32le", "-ac", "2",
                          "-ar", str(SR), "-"], capture_output=True, check=True, timeout=60).stdout
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2)


def _save(path: Path, x: np.ndarray) -> Path:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return path


def _level(x: np.ndarray, target_db: float) -> float:
    """Множитель, который приводит речь к нужной громкости. Паузы в расчёт не идут."""
    hop = SR // 50
    mono = x.mean(axis=1)[:len(x) // hop * hop].reshape(-1, hop)
    rms = np.sqrt((mono ** 2).mean(axis=1))
    spoken = rms[rms > 0.1 * rms.max()] if len(rms) and rms.max() > 0 else np.ones(1)
    return 10 ** (target_db / 20) / float(np.sqrt((spoken ** 2).mean()))


SFX_TOGETHER = 0.12   # звуки ближе этого, с, считаются одновременными
SFX_AT_ONCE = 2       # больше разных звуков в одной точке не играем: пачка выходит громче речи


def _thin(events: list) -> list:
    """Шкалы, наклейка и всплеск на одном бите дают по звуку каждый: одинаковые в одной точке играют один раз,
    и одновременно звучит не больше двух разных."""
    kept: list = []
    for kind, i, at in sorted(events, key=lambda e: e[2]):
        if kind != "voice":
            near = [k for k, _, t in kept if k != "voice" and abs(t - at) < SFX_TOGETHER]
            if kind in near or len(near) >= SFX_AT_ONCE:
                continue
        kept.append((kind, i, at))
    return kept


def _mix(job: Job, lines: dict[int, Line], mood: str, out: Path) -> None:
    """Голоса и эффекты раскладываются по дорожкам в numpy: каждый звук встаёт на своё место с точностью до сэмпла.
    FFmpeg остаётся только приглушение музыки под голос и громкость."""
    total = job.state["duration"]
    n = int(round(total * SR))
    voice_track, fx_track = np.zeros((n, 2)), np.zeros((n, 2))
    sounds = {name: _pcm(path) * SFX_VOLUME[name] for name, path in sfx.render_all(job.dir).items()}
    for kind, i, at in _thin(job.state["events"]):
        if kind == "voice":
            line = lines[i]
            clip = _pcm(job.p(f"line_{i:02d}.mp3"), voices.effects(line.role, line.emotion))
            track, clip = voice_track, clip * _level(clip, VOICE_LEVEL + voices.gain(line.emotion))
        else:
            track, clip = fx_track, sounds[kind.split(":")[1]]
        start = min(n, max(0, int(at * SR)))
        clip = clip[:n - start]
        track[start:start + len(clip)] += clip
    peak = max(1.0, float(np.abs(voice_track).max()), float(np.abs(fx_track).max()))
    voice_wav, fx_wav = _save(job.p("voice.wav"), voice_track / peak), _save(job.p("fx.wav"), fx_track / peak)

    music_file, how = music.pick_music(mood, total, job.dir)
    log(f"Музыка: {how}")
    graph = (
        "[0:a]asplit=2[voice][key];"
        f"[2:a]aresample={SR},aformat=channel_layouts=stereo,volume={settings.music_volume},afade=t=in:d=1,"
        f"afade=t=out:st={max(total - 1.5, 0):.3f}:d=1.5[bg];"
        "[bg][key]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=350[ducked];"
        "[voice][1:a][ducked]amix=inputs=3:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11,"
        f"aresample={SR}[aout]"
    )
    editor.ffmpeg(["-i", str(voice_wav), "-i", str(fx_wav),
                   "-stream_loop", "-1", "-t", f"{total:.3f}", "-i", str(music_file),
                   "-filter_complex", graph, "-map", "[aout]", "-c:a", "pcm_s16le", str(out)], timeout=180)
    if abs(editor.media_duration(out) - total) > 0.1:
        raise RuntimeError(f"звук получился {editor.media_duration(out):.2f} с вместо {total:.2f} с")


def finish(job: Job, lines: dict[int, Line], mood: str, caption: str, hashtags: list[str], started: float) -> Path:
    """Картинка готова (video.mp4) → звук, сведение, описание и обложка."""
    video, audio, final = job.p("video.mp4"), job.p("audio.wav"), job.p("final.mp4")
    progress(stage="mix")
    _mix(job, lines, mood, audio)
    # Remotion отдаёт yuvj420p (полный диапазон) — часть плееров и TikTok показывают такое пересвеченным,
    # поэтому видео перекодируется в стандартный ТВ-диапазон
    log("Сведение звука и картинки…")
    editor.ffmpeg(["-i", str(video), "-i", str(audio), "-map", "0:v", "-map", "1:a",
                   "-vf", f"scale={editor.BT709},format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                   "-profile:v", "high", *editor.BT709_TAGS, "-c:a", "aac", "-b:a", "192k", "-shortest",
                   "-movflags", "+faststart", str(final)])
    tags = " ".join("#" + t.lstrip("#").replace(" ", "") for t in hashtags)
    job.p("caption.txt").write_text(f"{caption}\n\n{tags}".strip(), "utf-8")
    editor.extract_cover(final, 1.0, job.p("cover.jpg"))
    job.state.update({"final": final.name, "caption": job.p("caption.txt").read_text("utf-8")})
    job.save()
    progress(stage="done", job=job.dir.name)
    log(f"Готово за {time.monotonic() - started:.0f} с: {final} ({job.state['duration']:.1f} с)")
    return final
