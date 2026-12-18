"""Оркестратор: промпт → сценарий → озвучка → кадры → проверка кадров → клипы → монтаж → пакет для публикации.

Каждая задача живёт в своей папке jobs/<id>/. Готовые файлы не пересоздаются, поэтому упавший
на середине запуск можно продолжить командой `resume`."""
from __future__ import annotations

import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from . import brain, editor
from .config import settings
from .log import log, progress
from .models import VideoPlan
from .providers import images, music, tts, video
from .subtitles import Overlay, build_ass

SCENE_PAD = 0.3    # пауза после реплики
TAIL = 0.9         # хвост после последней фразы


class Job:
    def __init__(self, path: Path):
        self.dir = Path(path).resolve()  # ffmpeg запускается из папки задачи — пути должны быть абсолютными
        self.dir.mkdir(parents=True, exist_ok=True)
        self.state_file = self.dir / "state.json"
        self.state: dict = json.loads(self.state_file.read_text("utf-8")) if self.state_file.exists() else {}

    def save(self) -> None:
        self.state_file.write_text(json.dumps(self.state, ensure_ascii=False, indent=2), "utf-8")

    @property
    def plan(self) -> VideoPlan:
        return VideoPlan.model_validate_json((self.dir / "plan.json").read_text("utf-8"))

    def p(self, name: str) -> Path:
        return self.dir / name


def new_job(title_hint: str) -> Job:
    slug = re.sub(r"[^\w]+", "-", title_hint.lower()).strip("-")[:40] or "video"
    return Job(settings.jobs_dir / f"{time.strftime('%Y%m%d-%H%M%S')}-{slug}")


def create(prompt: str, duration: int = 40, language: str = "ru", plan_file: Path | None = None,
           as_is: bool = False) -> Job:
    if plan_file:
        plan = VideoPlan.model_validate_json(Path(plan_file).read_text("utf-8"))
        log(f"План из файла: «{plan.title}», сцен: {len(plan.scenes)}")
    elif settings.has_claude:
        progress(stage="script")
        plan = brain.plan_video(prompt, duration, language, as_is)
    else:
        raise SystemExit("Сценарий писать некому: нет ни ANTHROPIC_API_KEY, ни Claude Code. Добавьте ключ в .env,\n"
                         "поставьте Claude Code или дайте готовый план (--plan), "
                         "например попросив Claude Code написать его (см. README).")
    job = new_job(plan.title)
    (job.p("plan.json")).write_text(plan.model_dump_json(indent=2), "utf-8")
    job.state.update({"prompt": prompt, "as_is": as_is})
    job.save()
    return job


def _voice(job: Job) -> None:
    plan = job.plan
    durations, all_words = [], []
    todo = [i for i in range(len(plan.scenes))
            if not (job.p(f"voice_{i:02d}.mp3").exists() and job.p(f"voice_{i:02d}.json").exists())]
    if todo:
        results = tts.speak_many([(plan.scenes[i].narration, job.p(f"voice_{i:02d}.mp3")) for i in todo],
                                 plan.language)
        for i, words in zip(todo, results):
            job.p(f"voice_{i:02d}.json").write_text(json.dumps([w.__dict__ for w in words], ensure_ascii=False),
                                                     "utf-8")
    t = 0.0
    for i, s in enumerate(plan.scenes):
        mp3 = job.p(f"voice_{i:02d}.mp3")
        words = [tts.Word(**w) for w in json.loads(job.p(f"voice_{i:02d}.json").read_text("utf-8"))]
        # длина сцены — до конца последнего слова: хвостовую тишину TTS отрезаем
        spoken = words[-1].end if words else editor.media_duration(mp3)
        d = spoken + SCENE_PAD
        if i == len(plan.scenes) - 1:
            d += TAIL
        d = max(d, 2.0)
        all_words += [tts.Word(t + w.start, t + w.end, w.text) for w in words]
        durations.append(round(d, 3))
        t += d
    job.state["durations"] = durations
    job.state["words"] = [w.__dict__ for w in all_words]
    job.save()
    log(f"Озвучка готова: {len(plan.scenes)} реплик, {t:.1f} с")


def _images(job: Job, only: list[int] | None = None) -> None:
    plan = job.plan
    todo = [i for i in range(len(plan.scenes)) if (only is None and not job.p(f"img_{i:02d}.jpg").exists())
            or (only is not None and i in only)]
    if not todo:
        return
    used = job.state.setdefault("image_provider", {})

    def one(i: int) -> None:
        used[str(i)] = images.generate_image(plan.scenes[i].visual_prompt, job.p(f"img_{i:02d}.jpg"))
        log(f"  кадр {i + 1}/{len(plan.scenes)} ← {used[str(i)]}")

    log(f"Генерирую кадры: {len(todo)}")
    with ThreadPoolExecutor(max_workers=4 if settings.fal_key else 1) as ex:
        list(ex.map(one, todo))
    job.save()


def _review(job: Job) -> None:
    """Claude смотрит кадры и перегенерирует брак (один круг)."""
    if not settings.has_claude or job.state.get("reviewed"):
        return
    plan = job.plan
    log("Claude проверяет кадры…")
    review = brain.review_images(plan, {i: job.p(f"img_{i:02d}.jpg") for i in range(len(plan.scenes))})
    bad = [v for v in review.verdicts if not v.ok and 0 <= v.scene_index < len(plan.scenes)]
    for v in bad:
        log(f"  сцена {v.scene_index + 1} в брак: {v.problem}")
        plan.scenes[v.scene_index].visual_prompt = v.new_visual_prompt
    if bad:
        job.p("plan.json").write_text(plan.model_dump_json(indent=2), "utf-8")
        _images(job, only=[v.scene_index for v in bad])
    job.state["reviewed"] = True
    job.save()


def _clips(job: Job) -> list[Path]:
    plan = job.plan
    durations = job.state["durations"]
    n = len(plan.scenes)
    sources = job.state.setdefault("visual_source", {})
    used_stock: set[int] = set()
    ai_budget = settings.max_ai_video_scenes
    clips = []
    for i, s in enumerate(plan.scenes):
        length = durations[i] + (editor.TRANSITION if i < n - 1 else 0)
        clip = job.p(f"clip_{i:02d}.mp4")
        clips.append(clip)
        if clip.exists():
            continue
        src = None
        if s.visual_source == "ai_video" and ai_budget > 0 and video.fal_video.available():
            try:
                raw = job.p(f"aivideo_{i:02d}.mp4")
                if not raw.exists():
                    video.generate_ai_video(s.visual_prompt, job.p(f"img_{i:02d}.jpg"), raw, length)
                src, ai_budget = raw, ai_budget - 1
                sources[str(i)] = "ai_video"
            except Exception as e:
                log(f"  сцена {i + 1}: AI-видео не вышло ({e}), беру картинку")
        elif s.visual_source == "stock_video" and video.pexels.available():
            try:
                raw = job.p(f"stock_{i:02d}.mp4")
                if not raw.exists():
                    video.find_stock_video(s.stock_query, raw, length, used_stock)
                src = raw
                sources[str(i)] = "stock_video"
            except Exception as e:
                log(f"  сцена {i + 1}: сток не нашёлся ({e}), беру картинку")
        if src:
            editor.video_clip(src, length, clip)
        else:
            sources[str(i)] = "ai_image"
            editor.image_clip(job.p(f"img_{i:02d}.jpg"), s.motion, length, clip)
        log(f"  клип {i + 1}/{n} готов ({sources[str(i)]}, {length:.1f} с)")
    job.save()
    return clips


def _subtitles(job: Job) -> Path:
    plan = job.plan
    durations = job.state["durations"]
    words = [tts.Word(**w) for w in job.state["words"]]
    starts = [sum(durations[:i]) for i in range(len(durations))]
    hook_end = min(2.3, durations[0] - 0.1)
    hook = Overlay(0.0, hook_end, plan.hook) if plan.hook.strip() else None
    labels = []
    for i, s in enumerate(plan.scenes):
        if not s.on_screen_text.strip():
            continue
        a = starts[i] + 0.1
        if i == 0 and hook:
            a = hook_end + 0.05
        b = starts[i] + durations[i] - 0.05
        if b - a > 0.6:
            labels.append(Overlay(a, b, s.on_screen_text))
    out = job.p("subs.ass")
    build_ass(words, hook, labels, out)
    return out


def _package(job: Job, final: Path) -> None:
    plan = job.plan
    tags = " ".join("#" + t.lstrip("#").replace(" ", "") for t in plan.hashtags)
    caption = f"{plan.caption}\n\n{tags}".strip()
    job.p("caption.txt").write_text(caption, "utf-8")
    editor.extract_cover(final, min(1.0, job.state["durations"][0] / 2), job.p("cover.jpg"))
    job.state["final"] = final.name
    job.state["caption"] = caption
    job.save()


def render(job: Job) -> Path:
    t0 = time.monotonic()
    plan = job.plan
    log(f"Задача: {job.dir}")
    progress(stage="voice", job=job.dir.name)
    _voice(job)
    progress(stage="images")
    _images(job)
    _review(job)
    progress(stage="render")
    clips = _clips(job)
    subs = _subtitles(job)
    durations = job.state["durations"]
    track, how = music.pick_music(plan.music_mood, sum(durations), job.dir)
    log(f"Музыка: {how}")
    progress(stage="mix")
    final = job.p("final.mp4")
    voices = [job.p(f"voice_{i:02d}.mp3") for i in range(len(plan.scenes))]
    editor.assemble(clips, durations, voices, track, subs, final, job.dir)
    _package(job, final)
    progress(stage="done", job=job.dir.name)
    log(f"Готово за {time.monotonic() - t0:.0f} с: {final} ({sum(durations):.1f} с)")
    return final
