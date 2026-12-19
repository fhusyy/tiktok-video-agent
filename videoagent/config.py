"""Настройки из .env и переменных окружения."""
from __future__ import annotations

import os
import shutil
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _claude_cli() -> str:
    """Путь к установленному Claude Code: из .env, из PATH или из папки официального установщика."""
    local = Path.home() / ".local" / "bin" / ("claude.exe" if os.name == "nt" else "claude")
    return _env("CLAUDE_CLI") or shutil.which("claude") or (str(local) if local.exists() else "")


def _ffmpeg_exe() -> str:
    found = _env("FFMPEG_PATH") or shutil.which("ffmpeg")
    if found:
        return found
    import imageio_ffmpeg

    return imageio_ffmpeg.get_ffmpeg_exe()


@dataclass
class Settings:
    # Мозг
    anthropic_api_key: str = field(default_factory=lambda: _env("ANTHROPIC_API_KEY"))
    anthropic_base_url: str = field(default_factory=lambda: _env("VA_ANTHROPIC_BASE_URL", "https://api.anthropic.com"))
    claude_model: str = field(default_factory=lambda: _env("CLAUDE_MODEL", "claude-opus-5-5"))
    claude_cli: str = field(default_factory=_claude_cli)
    claude_effort: str = field(default_factory=lambda: _env("CLAUDE_EFFORT", "high"))

    # Визуал
    pollinations_token: str = field(default_factory=lambda: _env("POLLINATIONS_TOKEN"))
    fal_key: str = field(default_factory=lambda: _env("FAL_KEY"))
    fal_image_model: str = field(default_factory=lambda: _env("FAL_IMAGE_MODEL", "fal-ai/flux/schnell"))
    fal_video_model: str = field(
        default_factory=lambda: _env("FAL_VIDEO_MODEL", "fal-ai/kling-video/v2.1/standard/image-to-video")
    )
    pexels_api_key: str = field(default_factory=lambda: _env("PEXELS_API_KEY"))
    max_ai_video_scenes: int = field(default_factory=lambda: int(_env("MAX_AI_VIDEO_SCENES", "2")))

    # Сколько кругов самопроверки 3D-сценки делать перед рендером (0 — выключить)
    review_rounds: int = field(default_factory=lambda: int(_env("REVIEW_ROUNDS", "2")))

    # Частота кадров 3D-сценки: 60 — плавно, 30 — рендер вдвое быстрее
    skit_fps: int = field(default_factory=lambda: int(_env("SKIT_FPS", "60")))

    # Звук
    eleven_api_key: str = field(default_factory=lambda: _env("ELEVENLABS_API_KEY"))
    eleven_model: str = field(default_factory=lambda: _env("ELEVENLABS_MODEL", "eleven_multilingual_v2"))
    default_voice_ru: str = field(default_factory=lambda: _env("VOICE_RU", "ru-RU-DmitryNeural"))
    default_voice_en: str = field(default_factory=lambda: _env("VOICE_EN", "en-US-AndrewMultilingualNeural"))
    voice_rate: str = field(default_factory=lambda: _env("VOICE_RATE", "+15%"))
    music_dir: Path = field(default_factory=lambda: Path(_env("MUSIC_DIR", str(ROOT / "assets" / "music"))))
    music_volume: float = field(default_factory=lambda: float(_env("MUSIC_VOLUME", "0.2")))

    # Видео
    width: int = 1080
    height: int = 1920
    fps: int = 30
    font: str = field(default_factory=lambda: _env("SUB_FONT", "Arial Black"))
    ffmpeg: str = field(default_factory=_ffmpeg_exe)

    # TikTok
    tiktok_client_key: str = field(default_factory=lambda: _env("TIKTOK_CLIENT_KEY"))
    tiktok_client_secret: str = field(default_factory=lambda: _env("TIKTOK_CLIENT_SECRET"))
    tiktok_redirect_uri: str = field(
        default_factory=lambda: _env("TIKTOK_REDIRECT_URI", "http://localhost:8765/callback/")
    )
    tiktok_token_file: Path = field(default_factory=lambda: ROOT / ".tiktok_token.json")

    jobs_dir: Path = field(default_factory=lambda: Path(_env("JOBS_DIR", str(ROOT / "jobs"))))

    @property
    def has_claude(self) -> bool:
        """Есть чем думать: API-ключ или установленный Claude Code."""
        return bool(self.anthropic_api_key or self.claude_cli)


settings = Settings()
