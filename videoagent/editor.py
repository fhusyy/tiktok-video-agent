"""Монтаж на FFmpeg: движение камеры по картинкам, нарезка видео, переходы, голос + музыка
с автоприглушением (ducking), громкость под TikTok, вшитые субтитры, 1080×1920 H.264."""
from __future__ import annotations

import random
import re
import subprocess
from pathlib import Path

from .config import settings
from .log import log

TRANSITION = 0.4
# Кадры рендера и картинок переводятся в YUV по BT.601; телефоны ждут HD-видео в BT.709 и без разметки цвета
# показывают его чуть иначе. Готовый ролик пересчитывается в BT.709, ТВ-диапазон, и размечается явно.
BT709 = ("in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv,"
         "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv")
BT709_TAGS = ["-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
TRANSITIONS = ["fade", "smoothleft", "smoothup", "circleopen", "fadeblack", "smoothright", "zoomin"]


def ffmpeg(args: list[str], cwd: Path | None = None, timeout: int = 1800) -> None:
    cmd = [settings.ffmpeg, "-hide_banner", "-loglevel", "error", "-y", *args]
    try:
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=timeout)
    except subprocess.TimeoutExpired:
        raise RuntimeError(f"ffmpeg завис и остановлен через {timeout} с:\n{' '.join(cmd)}") from None
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg упал:\n{' '.join(cmd)}\n{r.stderr[-3000:]}")


def media_duration(path: Path) -> float:
    r = subprocess.run([settings.ffmpeg, "-hide_banner", "-i", str(path)], capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
    if not m:
        raise RuntimeError(f"не удалось узнать длительность {path}")
    h, mi, s = m.groups()
    return int(h) * 3600 + int(mi) * 60 + float(s)


def _motion_expr(motion: str, frames: int) -> tuple[str, str, str]:
    p = f"(on/{frames})"
    cx, cy = "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)"
    return {
        "zoom_in": (f"1+0.18*{p}", cx, cy),
        "zoom_out": (f"1.18-0.18*{p}", cx, cy),
        "pan_left": ("1.15", f"(iw-iw/zoom)*(1-{p})", cy),
        "pan_right": ("1.15", f"(iw-iw/zoom)*{p}", cy),
        "pan_up": ("1.15", cx, f"(ih-ih/zoom)*(1-{p})"),
        "pan_down": ("1.15", cx, f"(ih-ih/zoom)*{p}"),
    }.get(motion, (f"1+0.18*{p}", cx, cy))


def image_clip(image: Path, motion: str, seconds: float, out: Path) -> None:
    """Ken Burns: перед zoompan увеличиваем кадр вдвое, чтобы движение было плавным, без «дрожи»."""
    W, H, fps = settings.width, settings.height, settings.fps
    frames = max(int(round(seconds * fps)), 1)
    z, x, y = _motion_expr(motion, frames)
    vf = (f"scale={W * 2}:{H * 2}:flags=lanczos:out_range=tv,"
          f"zoompan=z='{z}':x='{x}':y='{y}':d={frames}:s={W}x{H}:fps={fps},"
          f"setsar=1,format=yuv420p")
    ffmpeg(["-i", str(image), "-vf", vf, "-frames:v", str(frames), "-c:v", "libx264", "-preset", "veryfast",
            "-crf", "16", str(out)])


def video_clip(src: Path, seconds: float, out: Path) -> None:
    W, H, fps = settings.width, settings.height, settings.fps
    vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={fps},setsar=1,format=yuv420p"
    ffmpeg(["-stream_loop", "-1", "-i", str(src), "-t", f"{seconds:.3f}", "-an", "-vf", vf,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", str(out)])


def assemble(clips: list[Path], durations: list[float], voices: list[Path], music: Path,
             subs: Path, out: Path, job_dir: Path) -> None:
    """clips[i] длиной durations[i] (+TRANSITION для всех, кроме последнего) — так каждая
    сцена появляется ровно тогда, когда начинается её озвучка."""
    n = len(clips)
    total = sum(durations)
    args: list[str] = []
    for c in clips:
        args += ["-i", str(c)]
    for v in voices:
        args += ["-i", str(v)]
    args += ["-stream_loop", "-1", "-i", str(music)]
    music_idx = 2 * n

    f: list[str] = []
    # видео: цепочка переходов
    prev = "[0:v]"
    offset = 0.0
    for i in range(1, n):
        offset += durations[i - 1]
        t = random.choice(TRANSITIONS)
        f.append(f"{prev}[{i}:v]xfade=transition={t}:duration={TRANSITION}:offset={offset:.3f}[x{i}]")
        prev = f"[x{i}]"
    f.append(f"{prev}subtitles=filename={subs.name},scale={BT709},format=yuv420p[vout]")

    # голос: каждая реплика дополняется тишиной до длины своей сцены
    for i in range(n):
        f.append(f"[{n + i}:a]aresample=48000,aformat=channel_layouts=stereo,"
                 f"atrim=0:{durations[i]:.3f},apad=whole_dur={durations[i]:.3f}[v{i}]")
    f.append("".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=0:a=1,asplit=2[voice][key]")
    # музыка: приглушается, когда говорит диктор
    f.append(f"[{music_idx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{total:.3f},"
             f"volume={settings.music_volume},afade=t=in:d=1,afade=t=out:st={max(total - 2, 0):.3f}:d=2[bg]")
    f.append("[bg][key]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[ducked]")
    f.append("[voice][ducked]amix=inputs=2:normalize=0:duration=first,"
             "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]")

    args += ["-filter_complex", ";".join(f), "-map", "[vout]", "-map", "[aout]",
             "-t", f"{total:.3f}", "-r", str(settings.fps),
             "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-profile:v", "high", "-pix_fmt", "yuv420p",
             *BT709_TAGS, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out)]
    log("Финальный монтаж…")
    ffmpeg(args, cwd=job_dir)


def extract_cover(video: Path, at: float, out: Path) -> None:
    ffmpeg(["-ss", f"{at:.2f}", "-i", str(video), "-frames:v", "1", "-q:v", "2", str(out)])
