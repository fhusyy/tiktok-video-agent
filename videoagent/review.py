"""Самопроверка сценки и истории до полного рендера.

Из каждого плана берётся один стоп-кадр. Код сам ловит измеримое (темнота, пересвет, однообразные планы,
затянутые реплики), Claude смотрит кадры глазами зрителя и возвращает исправленные биты. Правки попадают
в plan.json, затронутые реплики переозвучиваются, и кадры проверяются ещё раз. Полный рендер идёт один раз,
по уже исправленному сценарию.
"""
from __future__ import annotations

import json
import shutil
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from . import stage
from .config import settings
from .log import log, progress
from .models import SkitPlan, SkitReview
from .pipeline import Job

FPS = 30
MAX_STILLS = 24
DARK, BRIGHT = 0.10, 0.80       # средняя яркость кадра 0..1, за пределами — проблема (ночная комната ~0.15)
TARGET_LIGHT = 0.18             # к какой яркости тянуть слишком тёмный ролик
LIGHT_RANGE = (0.6, 1.8)
LONG_LINE = 6.0                 # реплика дольше — зритель заскучает
SAME_SHOT_RUN = 3               # столько одинаковых планов подряд — однообразно
GOOD_SCORE = 8                  # с такой оценкой ещё один круг не нужен: правки вносятся, лимит Claude бережётся


@dataclass
class Still:
    frame: int
    beat: int
    shot: str
    path: Path
    luma: float = 0.0
    beat_seconds: float = 0.0


@dataclass(frozen=True)
class Rules:
    """Чем проверка одного стиля отличается от другого."""
    beats: Callable             # plan → все биты по порядку
    measure: Callable           # (plan, props, stills) → замечания, найденные кодом
    judge: Callable             # (plan, stills, notes) → вердикт Claude
    apply: Callable             # (plan, verdict) → сколько правок внесено
    repair: Callable = lambda plan, stills: False   # что код может исправить сам, без Claude


def _pick(props: dict) -> list[Still]:
    """По кадру на каждый план, ближе к концу: к этому моменту экран допечатан и наклейки вылетели."""
    shots, total = props["shots"], props["durationInFrames"]
    out = []
    for i, s in enumerate(shots):
        end = shots[i + 1]["start"] if i + 1 < len(shots) else total
        frame = int(s["start"] + (end - s["start"]) * 0.6)
        beat = max((k for k, b in enumerate(props["beats"]) if b["start"] <= frame), default=0)
        b = props["beats"][beat] if props["beats"] else {"start": 0, "end": 0}
        out.append(Still(frame, beat, f"{s['name']} {s['target']}".strip(), Path(), beat_seconds=(b["end"] - b["start"]) / FPS))
    if len(out) > MAX_STILLS:
        out = [out[round(k * (len(out) - 1) / (MAX_STILLS - 1))] for k in range(MAX_STILLS)]
    return out


def _luma(path: Path) -> float:
    rgb = np.asarray(Image.open(path).convert("RGB").resize((54, 96)), dtype=float) / 255
    return float((rgb @ np.array([0.2126, 0.7152, 0.0722])).mean())


def _sheet(stills: list[Still], out: Path) -> None:
    w, h, cap, cols = 270, 480, 26, 6
    rows = -(-len(stills) // cols)
    sheet = Image.new("RGB", (w * cols, (h + cap) * rows), "#111")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(16)
    for i, s in enumerate(stills):
        x, y = (i % cols) * w, (i // cols) * (h + cap)
        sheet.paste(Image.open(s.path).convert("RGB").resize((w, h)), (x, y + cap))
        draw.text((x + 6, y + 4), f"beat {s.beat} | {s.shot} | {s.frame / FPS:.1f}s", fill="white", font=font)
    sheet.save(out, quality=88)


def measure_frames(props: dict, stills: list[Still]) -> list[str]:
    """Замечания, которые видны без нейросети: свет и длина реплик."""
    notes = []
    for s in stills:
        if s.luma < DARK:
            notes.append(f"Бит {s.beat}: кадр слишком тёмный (яркость {s.luma:.2f}).")
        elif s.luma > BRIGHT:
            notes.append(f"Бит {s.beat}: кадр пересвечен (яркость {s.luma:.2f}).")
    for i, b in enumerate(props["beats"]):
        seconds = (b["end"] - b["start"]) / FPS
        if b["speaker"] and seconds > LONG_LINE:
            notes.append(f"Бит {i}: реплика длится {seconds:.1f} с, это долго.")
    return notes


def measure(plan: SkitPlan, props: dict, stills: list[Still]) -> list[str]:
    notes = measure_frames(props, stills)
    views = [(b.shot, b.shot_target) for b in plan.beats]
    for i in range(len(views) - SAME_SHOT_RUN + 1):
        if len(set(views[i:i + SAME_SHOT_RUN])) == 1:
            notes.append(f"Биты {i}-{i + SAME_SHOT_RUN - 1}: один и тот же план подряд.")
    if plan.beats and not plan.beats[0].screen and any(b.shot == "screen" for b in plan.beats):
        notes.append("Экран ноутбука показан, но на первом бите не задан.")
    return notes


def problems_in(plan: SkitPlan) -> list[str]:
    """Ошибки, с которыми сценарий нельзя рендерить: ссылки на несуществующих персонажей и т. п."""
    ids = {c.id for c in plan.characters}
    bad = []
    if len(ids) != len(plan.characters):
        bad.append("у двух персонажей одинаковый id")
    if sum(c.kind == "human" for c in plan.characters) > 1:
        bad.append("человечек может быть только один")
    if not any(b.line.strip() and b.speaker for b in plan.beats):
        bad.append("в сценарии нет ни одной реплики")
    for i, b in enumerate(plan.beats):
        if b.speaker and b.speaker not in ids:
            bad.append(f"бит {i}: говорит неизвестный персонаж «{b.speaker}»")
        if b.shot in ("closeup", "medium") and b.shot_target not in ids:
            bad.append(f"бит {i}: план неизвестного персонажа «{b.shot_target}»")
    return bad


def _fix_light(plan: SkitPlan, stills: list[Still]) -> bool:
    typical = float(np.median([s.luma for s in stills]))
    if DARK <= typical <= BRIGHT:
        return False
    goal = TARGET_LIGHT if typical < DARK else BRIGHT - 0.1
    light = float(np.clip(plan.light * goal / max(typical, 0.02), *LIGHT_RANGE))
    if abs(light - plan.light) < 0.05:
        return False
    log(f"  правлю свет: {plan.light:.2f} → {light:.2f}")
    plan.light = round(light, 2)
    return True


def apply(plan: SkitPlan, verdict: SkitReview) -> int:
    """Вносит правки Claude. Бит, который сломал бы сценарий, отбрасывается, остальные остаются."""
    changed = 0
    for fix in verdict.fixes:
        if not 0 <= fix.beat_index < len(plan.beats) or fix.beat == plan.beats[fix.beat_index]:
            continue
        old = plan.beats[fix.beat_index]
        plan.beats[fix.beat_index] = fix.beat
        broken = problems_in(plan)
        if broken:
            plan.beats[fix.beat_index] = old
            log(f"  бит {fix.beat_index}: правка отклонена ({broken[0]})")
            continue
        changed += 1
        log(f"  бит {fix.beat_index}: {fix.problem}")
    light = round(float(np.clip(verdict.light, *LIGHT_RANGE)), 2)
    if abs(light - plan.light) >= 0.05:
        log(f"  свет: {plan.light:.2f} → {light:.2f}")
        plan.light = light
        changed += 1
    return changed


def _judge(plan: SkitPlan, stills: list[Still], notes: list[str]) -> SkitReview:
    from . import brain

    return brain.review_skit(plan, stills, notes)


SKIT = Rules(beats=lambda plan: plan.beats, measure=measure, judge=_judge, apply=apply, repair=_fix_light)


def _keep_text(beats: list, verdict) -> None:
    """Сценарий принёс человек: проверка может менять игру и камеру, но не слова и не того, кто их говорит."""
    for fix in verdict.fixes:
        if 0 <= fix.beat_index < len(beats):
            own = beats[fix.beat_index]
            fix.beat = fix.beat.model_copy(update={"line": own.line, "speaker": own.speaker})


def snapshot(job: Job, plan, props: dict, round_no: int, rules: Rules = SKIT) -> tuple[list[Still], list[str], Path]:
    """Стоп-кадры, замеры и раскадровка одного круга проверки."""
    folder = job.p(f"review/round_{round_no}")
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    props_file = folder / "props.json"
    props_file.write_text(json.dumps(props, ensure_ascii=False), "utf-8")
    stills = _pick(props)
    for s, path in zip(stills, stage.stills(props_file, [s.frame for s in stills], folder)):
        s.path, s.luma = path, _luma(path)
    sheet = folder / "sheet.jpg"
    _sheet(stills, sheet)
    return stills, rules.measure(plan, props, stills), sheet


def run(job: Job, plan, build, rules: Rules = SKIT) -> dict:
    """Круги «кадры → замечания → правки». build(plan) озвучивает изменённое и собирает props."""
    props = build(plan)
    if settings.review_rounds < 1:
        return props
    history = []
    for round_no in range(1, settings.review_rounds + 1):
        log(f"Самопроверка, круг {round_no}: смотрю кадры…")
        progress(stage="review")
        stills, notes, sheet = snapshot(job, plan, props, round_no, rules)
        for n in notes:
            log(f"  замечено: {n}")
        entry = {"round": round_no, "notes": notes, "sheet": str(sheet.relative_to(job.dir))}
        if settings.has_claude:
            try:
                as_is = job.state.get("as_is")
                verdict = rules.judge(plan, stills, [*notes, "Текст реплик дал автор ролика, менять его нельзя."] if as_is else notes)
                if as_is:
                    _keep_text(rules.beats(plan), verdict)
            except Exception as e:  # проверка не должна ронять сборку: ролик без правок лучше, чем никакого
                log(f"  Claude не смог проверить кадры: {e}")
                history.append(entry)
                break
            entry.update(score=verdict.score, summary=verdict.summary)
            log(f"  оценка Claude: {verdict.score}/10. {verdict.summary}")
            changed = rules.apply(plan, verdict)
        else:
            changed = int(rules.repair(plan, stills))
        entry["changed"] = changed
        history.append(entry)
        if not changed:
            break
        job.p("plan.json").write_text(plan.model_dump_json(indent=2), "utf-8")
        props = build(plan)
        if entry.get("score", 0) >= GOOD_SCORE:
            log(f"  оценка {entry['score']}/10 — хватит, следующий круг не нужен")
            break
    job.p("review/review.json").write_text(json.dumps(history, ensure_ascii=False, indent=2), "utf-8")
    log(f"Раскадровка: {job.dir / history[-1]['sheet']}")
    return props
