"""Генерация кадров. Порядок: fal.ai (Flux, платно) → Pollinations (Flux, бесплатно) → процедурная заглушка."""
from __future__ import annotations

import io
import random
import re
import threading
import time
import urllib.parse
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageFilter

from ..config import settings
from .base import http, run_chain


def fit_cover(img: Image.Image, w: int, h: int) -> Image.Image:
    """Масштабирует и обрезает по центру до точного размера w×h."""
    img = img.convert("RGB")
    scale = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    left, top = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((left, top, left + w, top + h))


class FalImage:
    name = "fal-flux"

    def available(self) -> bool:
        return bool(settings.fal_key)

    def generate(self, prompt: str, seed: int) -> Image.Image:
        r = http(
            "POST",
            f"https://fal.run/{settings.fal_image_model}",
            headers={"Authorization": f"Key {settings.fal_key}"},
            json={"prompt": prompt, "image_size": {"width": 1080, "height": 1920}, "seed": seed,
                  "num_images": 1, "enable_safety_checker": True},
            timeout=180,
        )
        url = r.json()["images"][0]["url"]
        return Image.open(io.BytesIO(http("GET", url).content))


class _RateLimited(Exception):
    def __init__(self, seconds: int):
        super().__init__(f"лимит: 1 картинка в {seconds} с")
        self.seconds = seconds


class PollinationsImage:
    """Бесплатный Flux без ключа. Внизу справа ставит водяной знак — срезаем нижние 6%.

    Без токена лимит — 1 картинка в ~45 с с одного IP, причём ранний повтор сбрасывает таймер,
    поэтому держим паузу между запросами сами. С POLLINATIONS_TOKEN лимиты заметно мягче."""

    name = "pollinations-flux"

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._next_at = 0.0
        self._gap = 0.0 if settings.pollinations_token else 46.0

    def available(self) -> bool:
        return True

    def generate(self, prompt: str, seed: int) -> Image.Image:
        with self._lock:  # строго по одному запросу
            for _ in range(4):
                wait = self._next_at - time.monotonic()
                if wait > 0:
                    time.sleep(wait)
                try:
                    return self._request(prompt, seed)
                except _RateLimited as e:
                    self._gap = max(self._gap, e.seconds + 1)
                finally:
                    self._next_at = time.monotonic() + self._gap
            raise RuntimeError("лимит бесплатного уровня не отпускает")

    def _request(self, prompt: str, seed: int) -> Image.Image:
        q = urllib.parse.quote(prompt[:900])
        params = {"width": 768, "height": 1440, "model": "flux", "nologo": "true", "seed": seed, "enhance": "false"}
        headers = {}
        if settings.pollinations_token:
            headers["Authorization"] = f"Bearer {settings.pollinations_token}"
        r = requests.get(f"https://image.pollinations.ai/prompt/{q}", params=params, headers=headers, timeout=180)
        if r.status_code in (402, 429):
            m = re.search(r"every (\d+) seconds", r.text)
            raise _RateLimited(int(m.group(1)) if m else 45)
        r.raise_for_status()
        if not r.headers.get("content-type", "").startswith("image/"):
            raise RuntimeError(f"вернул не картинку: {r.text[:200]}")
        img = Image.open(io.BytesIO(r.content))
        cut = int(img.height * 0.06)
        return img.crop((0, 0, img.width, img.height - cut))


class PlaceholderImage:
    """Последний рубеж: абстрактный градиент с «туманом», чтобы ролик собрался в любом случае."""

    name = "placeholder"

    def available(self) -> bool:
        return True

    def generate(self, prompt: str, seed: int) -> Image.Image:
        rng = np.random.default_rng(seed)
        w, h = 540, 960
        c1, c2 = rng.integers(10, 120, 3), rng.integers(60, 220, 3)
        t = np.linspace(0, 1, h)[:, None, None]
        grad = (c1 * (1 - t) + c2 * t) * np.ones((h, w, 3))
        noise = Image.fromarray((rng.random((h // 8, w // 8)) * 255).astype("uint8")).resize((w, h), Image.BICUBIC)
        fog = np.asarray(noise.filter(ImageFilter.GaussianBlur(25)), dtype=float)[..., None] / 255
        arr = np.clip(grad * (0.6 + 0.6 * fog), 0, 255).astype("uint8")
        return Image.fromarray(arr)


IMAGE_PROVIDERS = [FalImage(), PollinationsImage(), PlaceholderImage()]


def generate_image(prompt: str, out: Path, seed: int | None = None) -> str:
    seed = seed if seed is not None else random.randint(1, 10**6)
    img, used = run_chain(IMAGE_PROVIDERS, lambda p: p.generate(prompt, seed), "картинка")
    fit_cover(img, settings.width, settings.height).save(out, "JPEG", quality=92)
    return used
