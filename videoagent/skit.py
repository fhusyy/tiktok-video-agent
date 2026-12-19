"""Конвейер 3D-скетча: сценарий → голоса персонажей → тайминги, «губы», монтажные планы →
рендер 3D-сцены кодом (Remotion + Three.js, папка renderer/) → звук (голоса, эффекты, музыка) → final.mp4."""
from __future__ import annotations

import re
import time
from pathlib import Path

from . import pronounce, review, soundtrack
from .config import settings
from .log import log, progress
from .models import SkitBeat, SkitPlan
from .pipeline import Job, new_job
from .providers import tts
from .soundtrack import FPS, frames as _frames

LINE_GAP = 0.12           # пауза между репликами, с
SILENT_BEAT_MIN = 0.6     # минимальная длина немого бита, с
MAX_SHOT = 3.4            # дольше этого план режется на два: так склейки идут каждые 2-3 с
HOOK_SECONDS = 1.8
STICKER_STAGGER = 4       # кадров между наклейками (как в рендере)
CUBE_ORANGE = "#e8793f"   # кубик-маскот узнаётся по цвету: всегда классический оранжевый


def _phrases(line: str, words: list[tts.Word], start: float, language: str = "ru") -> list[tuple[float, float, str]]:
    """Субтитры фразами по 3-6 слов. Тайминг — от TTS, текст — из оригинальной реплики (с пунктуацией)."""
    tokens = line.split()
    # диктор мог сказать больше слов, чем написано («03:12» → «три двенадцать»): сопоставляем по словарю произношения
    words = pronounce.align(line, words, language) or words
    use_original = len(tokens) == len(words)
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append((w, tokens[i] if use_original else w.text))
        text_len = sum(len(t) + 1 for _, t in cur)
        ends_sentence = use_original and re.search(r"[.!?…:]$", tokens[i])  # «утра.» / «Нашёл!» → конец фразы
        if len(cur) >= 6 or text_len > 30 or (ends_sentence and len(cur) >= 2) or i == len(words) - 1:
            out.append((start + cur[0][0].start, start + cur[-1][0].end + 0.15, " ".join(t for _, t in cur)))
            cur = []
    return out


TARGETED = ("closeup", "medium", "insert")


def _shots(beats: list[dict], plan_beats: list[SkitBeat], characters: list[str]) -> list[dict]:
    shots: list[dict] = []
    last_speakers: list[str] = []
    for b, pb in zip(beats, plan_beats):
        target = pb.shot_target if pb.shot in TARGETED else ""
        dur = (b["end"] - b["start"]) / FPS
        if pb.speaker:
            last_speakers = [s for s in last_speakers if s != pb.speaker] + [pb.speaker]
        cand = {"start": b["start"], "name": pb.shot, "target": target}
        if not shots or (shots[-1]["name"], shots[-1]["target"]) != (pb.shot, target):
            shots.append(cand)
        if dur > MAX_SHOT:
            # Длинная реплика режется на два плана: после крупного плана говорящего — реакция слушателя,
            # после общего — крупный план говорящего.
            others = [c for c in reversed(last_speakers) if c != pb.speaker] + [c for c in characters if c != pb.speaker]
            if pb.shot == "closeup" and others:
                alt = {"name": "closeup", "target": others[0]}
            elif pb.shot != "closeup" and pb.speaker:
                alt = {"name": "closeup", "target": pb.speaker}
            else:
                alt = {"name": "wide", "target": ""}
            if (alt["name"], alt["target"]) == (pb.shot, target):
                alt = {"name": "desk" if pb.shot == "wide" else "wide", "target": ""}
            shots.append({"start": b["start"] + _frames(dur * 0.55), **alt})
    return _vary(shots)


def _vary(shots: list[dict]) -> list[dict]:
    """Каждый второй крупный план одного и того же персонажа становится средним: подряд одни головы утомляют."""
    seen: dict[str, int] = {}
    out = []
    for s in shots:
        if s["name"] == "closeup":
            seen[s["target"]] = seen.get(s["target"], 0) + 1
            if seen[s["target"]] % 2 == 0:
                s = {**s, "name": "medium"}
        if not out or (out[-1]["name"], out[-1]["target"]) != (s["name"], s["target"]):
            out.append(s)
    return out


def create(prompt: str, duration: int = 40, language: str = "ru", plan_file: Path | None = None,
           as_is: bool = False) -> Job:
    if plan_file:
        plan = SkitPlan.model_validate_json(Path(plan_file).read_text("utf-8"))
        log(f"Сценарий скетча из файла: «{plan.title}», битов: {len(plan.beats)}")
    elif settings.has_claude:
        from . import brain

        progress(stage="script")
        plan = brain.plan_skit(prompt, duration, language, as_is)
    else:
        raise SystemExit("Сценарий писать некому: нет ни ANTHROPIC_API_KEY, ни Claude Code. "
                         "Можно передать готовый сценарий через --plan (см. CLAUDE.md).")
    job = new_job(plan.title)
    job.p("plan.json").write_text(plan.model_dump_json(indent=2), "utf-8")
    job.state.update({"prompt": prompt, "style": "skit", "as_is": as_is})
    job.save()
    return job


def _spoken(plan: SkitPlan):
    role = {c.id: c.voice for c in plan.characters}
    return [(i, b, role[b.speaker]) for i, b in enumerate(plan.beats) if b.line.strip() and b.speaker]


def _voice(job: Job, plan: SkitPlan) -> list[list[tts.Word]]:
    said = soundtrack.speak(job, {i: soundtrack.Line(b.line, role, b.emotion) for i, b, role in _spoken(plan)}, plan.language)
    return [said.get(i, []) for i in range(len(plan.beats))]


def build_props(job: Job, plan: SkitPlan, words_per_beat: list[list[tts.Word]]) -> dict:
    beats, subs, screens, overlays, events = [], [], [], [], []
    t = 0.0
    for i, (b, words) in enumerate(zip(plan.beats, words_per_beat)):
        spoken = words[-1].end if words else 0.0
        dur = spoken + LINE_GAP + max(0.0, b.pause) if words else max(SILENT_BEAT_MIN, b.pause)
        start, end = _frames(t), _frames(t + dur)
        amp = soundtrack.envelope(job.p(f"line_{i:02d}.mp3"), end / FPS - start / FPS) if words else []
        beats.append({"start": start, "end": end, "speaker": b.speaker if words else "",
                      "focus": b.speaker or b.shot_target, "emotion": b.emotion,
                      "action": b.action, "amp": amp})
        if words:
            events.append(("voice", i, t))
            prefix = "шёпотом" if b.emotion == "whisper" and plan.language == "ru" else ""
            prefix = prefix or ("whispering" if b.emotion == "whisper" else "")
            subs += [{"start": _frames(a), "end": _frames(z), "text": txt, "prefix": prefix}
                     for a, z, txt in _phrases(b.line, words, t, plan.language)]
        if b.screen:
            s = b.screen
            screens.append({"start": start, "app": s.app, "accent": s.accent,
                            "messages": [m.model_dump() for m in s.messages],
                            "banner": {"title": s.banner_title, "subtitle": s.banner_subtitle} if s.banner_title else None})
            if s.banner_title:
                events.append(("sfx:error", i, t + 0.05))
            last = s.messages[-1].text if s.messages else ""
            typing_s = len(last) / 2.2 / FPS
            events += [("sfx:click", i, t + k * 0.09) for k in range(int(typing_s / 0.09))]
        if b.stickers:
            overlays.append({"type": "stickers", "start": start, "end": min(end + 12, start + 80), "items": b.stickers[:4]})
            events += [("sfx:pop", i, t + k * STICKER_STAGGER / FPS) for k in range(len(b.stickers[:4]))]
        if b.emoji:
            overlays.append({"type": "emoji", "start": start + 3, "end": start + 48, "items": b.emoji[:3]})
            events.append(("sfx:pop", i, t + 0.1))
        if b.action == "jump" and words:
            events.append(("sfx:boing", i, t))
        t += dur
    total = _frames(t + 0.4)
    shots = _shots(beats, plan.beats, [c.id for c in plan.characters])
    events += [("sfx:whoosh", -1, s["start"] / FPS - 0.12) for prev, s in zip(shots, shots[1:])
               if "screen" in (prev["name"], s["name"]) or "wide" in (prev["name"], s["name"])]
    props = {
        "durationInFrames": total,
        "fps": settings.skit_fps,
        "location": plan.location,
        "light": plan.light,
        "hook": {"text": plan.hook, "end": _frames(HOOK_SECONDS)},
        "characters": [{"id": c.id, "kind": c.kind, "name": c.name, "color": CUBE_ORANGE if c.kind == "cube" else c.color}
                       for c in plan.characters],
        "beats": beats, "shots": shots, "screens": screens, "subtitles": subs, "overlays": overlays,
    }
    job.state["events"] = events
    job.state["duration"] = total / FPS
    job.save()
    return props


def _load(job: Job) -> SkitPlan:
    plan = SkitPlan.model_validate_json(job.p("plan.json").read_text("utf-8"))
    broken = review.problems_in(plan)
    if broken:
        raise SystemExit("Ошибки в сценарии: " + "; ".join(broken))
    return plan


def preview(job: Job) -> Path:
    """Раскадровка без полного рендера: быстро посмотреть, что получится, и поправить plan.json."""
    plan = _load(job)
    log(f"Задача: {job.dir}")
    _, notes, sheet = review.snapshot(job, plan, build_props(job, plan, _voice(job, plan)), 0)
    for n in notes:
        log(f"  замечено: {n}")
    return sheet


def render(job: Job) -> Path:
    t0 = time.monotonic()
    plan = _load(job)
    log(f"Задача: {job.dir}")
    progress(stage="voice", job=job.dir.name)
    props = review.run(job, plan, lambda p: build_props(job, p, _voice(job, p)))
    soundtrack.render_video(job, props)
    clips = {i: soundtrack.Line(b.line, role, b.emotion) for i, b, role in _spoken(plan)}
    return soundtrack.finish(job, clips, plan.music_mood, plan.caption, plan.hashtags, t0)
