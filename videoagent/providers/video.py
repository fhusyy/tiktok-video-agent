"""Видеоисточники: нейросетевое видео (fal.ai: Kling / MiniMax Hailuo / Wan…) и стоковое видео (Pexels)."""
from __future__ import annotations

import base64
import time
from pathlib import Path

from ..config import settings
from ..log import log
from .base import http, run_chain


class FalVideo:
    """Image-to-video через очередь fal.ai. Модель задаётся в .env (FAL_VIDEO_MODEL),
    так что Kling можно заменить на MiniMax/Wan/Veo, не трогая код."""

    name = "fal-video"

    def available(self) -> bool:
        return bool(settings.fal_key)

    def generate(self, prompt: str, image: Path, out: Path, seconds: float) -> None:
        headers = {"Authorization": f"Key {settings.fal_key}"}
        data_uri = "data:image/jpeg;base64," + base64.b64encode(image.read_bytes()).decode()
        body = {
            "prompt": prompt + ", smooth cinematic camera motion",
            "image_url": data_uri,
            "duration": "10" if seconds > 5.5 else "5",
            "aspect_ratio": "9:16",
        }
        job = http("POST", f"https://queue.fal.run/{settings.fal_video_model}", headers=headers, json=body).json()
        status_url, result_url = job["status_url"], job["response_url"]
        deadline = time.monotonic() + 15 * 60
        while time.monotonic() < deadline:
            status = http("GET", status_url, headers=headers).json().get("status")
            if status == "COMPLETED":
                break
            if status in ("FAILED", "ERROR"):
                raise RuntimeError(f"генерация упала: {status}")
            time.sleep(8)
        else:
            raise TimeoutError("видео не сгенерировалось за 15 минут")
        url = http("GET", result_url, headers=headers).json()["video"]["url"]
        out.write_bytes(http("GET", url, timeout=300).content)


class PexelsVideo:
    name = "pexels"

    def available(self) -> bool:
        return bool(settings.pexels_api_key)

    def search(self, query: str, out: Path, seconds: float, used_ids: set[int]) -> None:
        r = http(
            "GET",
            "https://api.pexels.com/videos/search",
            headers={"Authorization": settings.pexels_api_key},
            params={"query": query, "orientation": "portrait", "per_page": 15},
        ).json()
        for v in r.get("videos", []):
            if v["id"] in used_ids or v.get("duration", 0) < seconds * 0.6:
                continue
            files = [f for f in v["video_files"] if f.get("height") and f["height"] >= 1280
                     and f["height"] > f["width"] and f.get("file_type") == "video/mp4"]
            if not files:
                continue
            best = min(files, key=lambda f: abs(f["height"] - 1920))
            out.write_bytes(http("GET", best["link"], timeout=300).content)
            used_ids.add(v["id"])
            return
        raise RuntimeError(f"ничего подходящего по запросу «{query}»")


fal_video = FalVideo()
pexels = PexelsVideo()


def generate_ai_video(prompt: str, image: Path, out: Path, seconds: float) -> str:
    log(f"  нейросетевое видео ({settings.fal_video_model}) — это может занять несколько минут")
    _, used = run_chain([fal_video], lambda p: p.generate(prompt, image, out, seconds), "AI-видео")
    return used


def find_stock_video(query: str, out: Path, seconds: float, used_ids: set[int]) -> str:
    _, used = run_chain([pexels], lambda p: p.search(query, out, seconds, used_ids), "стоковое видео")
    return used
