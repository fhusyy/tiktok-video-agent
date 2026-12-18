"""Мост к рендеру сцен кодом (папка renderer/, Remotion: Three.js для сценок, SVG для историй): сборка сцены, быстрые стоп-кадры, полный рендер."""
from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import time
from pathlib import Path

from .config import ROOT
from .log import log, progress

RENDERER = ROOT / "renderer"
BUNDLE = RENDERER / ".bundle"


def _tool(name: str) -> str:
    found = shutil.which(name)
    if not found:
        raise SystemExit(f"Для рендера нужен Node.js ({name}): https://nodejs.org")
    return found


def _run(args: list[str], what: str) -> None:
    r = subprocess.run(args, cwd=RENDERER, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"{what}: ошибка\n{r.stdout[-2000:]}\n{r.stderr[-3000:]}")


def source_key() -> str:
    """Отпечаток кода сцены: изменился код — старые сборка и видео не годятся."""
    h = hashlib.sha256()
    for f in sorted([*(RENDERER / "src").rglob("*.ts*"), RENDERER / "scripts" / "render.mjs", RENDERER / "package.json"]):
        h.update(f.relative_to(RENDERER).as_posix().encode())
        h.update(f.read_bytes())
    return h.hexdigest()[:16]


def ensure_bundle() -> Path:
    if not (RENDERER / "node_modules").exists():
        log("Ставлю зависимости рендера (npm install, один раз)…")
        _run([_tool("npm"), "install", "--no-fund", "--no-audit"], "npm install")
    key_file = RENDERER / ".bundle.key"
    key = source_key()
    if not (BUNDLE / "index.html").exists() or not key_file.exists() or key_file.read_text("utf-8") != key:
        log("Собираю код сцен…")
        _run([_tool("npx"), "remotion", "bundle", "src/index.ts", f"--out-dir={BUNDLE}", "--log=error"], "Сборка сцены")
        key_file.write_text(key, "utf-8")
    return BUNDLE


def stills(props_file: Path, frames: list[int], out_dir: Path) -> list[Path]:
    """Отдельные кадры в половинном размере: секунда на кадр вместо минут на весь ролик."""
    out_dir.mkdir(parents=True, exist_ok=True)
    config = out_dir / "frames.json"
    config.write_text(json.dumps({"bundle": str(ensure_bundle()), "props": str(props_file), "frames": frames,
                                  "out": str(out_dir)}), "utf-8")
    _run([_tool("node"), "scripts/frames.mjs", str(config)], "Стоп-кадры")
    return [out_dir / f"frame_{f:05d}.png" for f in frames]


def video(props_file: Path, total_frames: int, out: Path) -> None:
    bundle = ensure_bundle()
    log(f"Рендерю ролик: {total_frames} кадров…")
    t0 = time.monotonic()
    config = out.with_suffix(".render.json")
    config.write_text(json.dumps({"bundle": str(bundle), "props": str(props_file), "out": str(out)}), "utf-8")
    with subprocess.Popen([_tool("node"), "scripts/render.mjs", str(config)], cwd=RENDERER, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace") as p:
        other: list[str] = []
        for line in p.stdout:
            if line.startswith("progress "):
                progress(stage="render", share=float(line.split()[1]))
            else:
                other.append(line)
    if p.returncode != 0:
        raise RuntimeError("Рендер: ошибка\n" + "".join(other)[-3000:])
    config.unlink()
    log(f"  рендер занял {time.monotonic() - t0:.0f} с")
