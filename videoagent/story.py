"""Анимированная история: сценарий → голоса рассказчика и персонажей → тайминги, игра, камера →
рендер мультфильма кодом (renderer/src/story) → звук → final.mp4.

Сценарий описывает намерения («друг злится», «крупный план»), а кадры, координаты и длительности
считаются здесь по реальной озвучке."""
from __future__ import annotations

import re
import time
from pathlib import Path

from . import pronounce, review, soundtrack
from .config import settings
from .log import log, progress
from .models import StoryBeat, StoryPlan, StoryReview, StoryScene
from .pipeline import Job, new_job
from .providers import tts
from .soundtrack import FPS, frames

SCENE_LEAD = 0.28         # тишина в начале сцены: пока идёт переход, никто не говорит
WALK_IN = 0.45            # ещё столько ждём, если первым говорит тот, кто только входит в кадр
LINE_GAP = 0.1            # пауза между репликами, с
SILENT_BEAT_MIN = 0.6
TITLE_SECONDS = 2.1
TAIL = 0.7                # последний кадр держится после реплики
MAX_SHOT = 3.2            # дольше этого план режется на два
CAPTION_WORDS, CAPTION_CHARS = 4, 20
BUBBLE_CHARS = 62         # длиннее в облачко не помещается — уходит в субтитры
BADGE_SECONDS = 2.4
METER_STEP = 1            # меньшая перемена шкалы звука не издаёт

NARRATOR = "narrator"
ACCENT = "#ffd43b"
TONES = {"good": "#2fb36a", "bad": "#e5484d", "info": "#4a6cf0"}
LOOKS = {"left": -1, "viewer": 0, "right": 1}
EXITS = {"left": "left", "center": "right", "right": "right"}
PLACES = {2: {"left": 285, "center": 540, "right": 795}, 3: {"left": 215, "center": 540, "right": 865}}
SCALES = {2: 0.87, 3: 0.76}
# Интонация берётся из настроения говорящего: мультяшных настроений больше, чем голосовых
VOICE_MOOD = {"laugh": "happy", "love": "happy", "smug": "neutral", "cry": "sad", "bored": "sad",
              "scared": "surprised", "frozen": "neutral"}
BURST_SOUND = {"stars": "ding", "hearts": "ding", "money": "ding", "question": "boing", "glitch": "glitch", "shake": "drop"}

HEAD, GROUND, BEHIND = 668, 1322, 1300   # геометрия фигуры и сцены, как в Story.tsx
ZOOM = {"wide": 1.14, "medium": 1.34, "close": 1.86}
WIDE_Y = 938
HEAD_AT = {"medium": 870, "close": 850}  # на какой высоте экрана держать голову
PUSH = {"wide": 0.05, "medium": 0.06, "close": 0.08}


def beats_of(plan: StoryPlan) -> list[StoryBeat]:
    return [b for s in plan.scenes for b in s.beats]


def _staged(plan: StoryPlan):
    """Биты по порядку вместе со сценой и сквозным номером."""
    i = 0
    for scene in plan.scenes:
        for b in scene.beats:
            yield i, scene, b
            i += 1


def presence(scene: StoryScene, actor: str) -> tuple[int | None, int | None]:
    """Номера битов сцены, где персонаж входит и уходит; None — с начала или до конца сцены."""
    moves = {a.presence: k for k, b in enumerate(scene.beats) for a in b.acting if a.id == actor and a.presence != "same"}
    return moves.get("enter"), moves.get("leave")


def problems_in(plan: StoryPlan) -> list[str]:
    """Ошибки, с которыми историю нельзя рендерить."""
    ids = {c.id for c in plan.characters}
    labels = {m.label for m in plan.meters}
    bad = []
    if len(ids) != len(plan.characters):
        bad.append("у двух персонажей одинаковый id")
    if len(plan.meters) > 2:
        bad.append("шкал больше двух, в кадр не поместятся")
    for n, s in enumerate(plan.scenes):
        cast = [c.id for c in s.cast]
        if not s.beats:
            bad.append(f"сцена {n}: нет ни одного бита")
        if len(cast) > 3 or len({c.place for c in s.cast}) != len(cast):
            bad.append(f"сцена {n}: не больше трёх персонажей, каждый на своём месте")
        bad += [f"сцена {n}: неизвестный персонаж «{c}»" for c in cast if c not in ids]
        absent: dict[str, set[int]] = {}
        for c in s.cast:
            moves = [a.presence for b in s.beats for a in b.acting if a.id == c.id and a.presence != "same"]
            enter, leave = presence(s, c.id)
            if len(moves) > len(set(moves)) or (enter is not None and leave is not None and enter >= leave):
                bad.append(f"сцена {n}: «{c.id}» может войти и уйти только по разу, сначала войти")
            absent[c.id] = {k for k in range(len(s.beats)) if (enter is not None and k < enter) or (leave is not None and k > leave)}
        for k, b in enumerate(s.beats):
            named = [b.speaker, b.shot_target, b.burst_target, *(a.id for a in b.acting)]
            bad += [f"сцена {n}, бит {k}: «{x}» нет в этой сцене" for x in named if x and x not in cast]
            bad += [f"сцена {n}, бит {k}: «{x}» в этот момент нет в кадре" for x in (b.speaker, b.shot_target, b.burst_target)
                    if k in absent.get(x, ())]
            bad += [f"сцена {n}, бит {k}: нет шкалы «{m.label}»" for m in b.meters if m.label not in labels]
    if not any(b.line.strip() for b in beats_of(plan)):
        bad.append("в сценарии нет текста")
    return bad


def _lines(plan: StoryPlan) -> dict[int, soundtrack.Line]:
    voice = {c.id: c.voice for c in plan.characters}
    out, mood, scene_now = {}, {}, None
    for i, scene, b in _staged(plan):
        if scene is not scene_now:
            scene_now, mood = scene, {c.id: c.mood for c in scene.cast}
        mood |= {a.id: a.mood for a in b.acting if a.mood != "same" and a.when == "start"}
        if b.line.strip():
            said = mood.get(b.speaker, "neutral")
            out[i] = soundtrack.Line(b.line, voice.get(b.speaker, NARRATOR), VOICE_MOOD.get(said, said))
        mood |= {a.id: a.mood for a in b.acting if a.mood != "same"}
    return out


def _bare(word: str) -> str:
    return re.sub(r"[^\w%+-]", "", word.lower())


def _effects_time(b: StoryBeat, words: list[tts.Word], t: float, dur: float) -> float:
    """Когда срабатывают наклейка, всплеск и шкалы. Если в реплике есть ударное слово, то на нём:
    «и тут пришла… бабушка» — бабушка появляется на «бабушке», а не на «и». end оставляет реакцию после фразы."""
    if b.effects_at != "end" and words:
        accents = {_bare(w) for a in b.accents for w in a.split()}
        hit = next((w for w in words if _bare(w.text) in accents), None) if accents else None
        if hit:
            return t + max(0.0, hit.start - 0.04)
    return {"start": t + 0.05, "middle": t + dur / 2, "end": t + dur - 0.35}[b.effects_at]


def _captions(b: StoryBeat, words: list[tts.Word], start: float, until: float) -> list[dict]:
    """Текст на экране кусками по 2-4 слова; каждое слово знает, когда его произносят."""
    tokens = b.line.split()
    language = "ru" if re.search(r"[а-яё]", b.line, re.I) else "en"
    words = pronounce.align(b.line, words, language) or words
    if len(tokens) != len(words):  # TTS посчитал слова иначе (числа, дефисы): раскладываем текст по времени речи
        span = words[-1].end - words[0].start
        total = sum(len(t) for t in tokens)
        at, spread = words[0].start, []
        for t in tokens:
            spread.append(tts.Word(at, at + span * len(t) / total, t))
            at += span * len(t) / total
        words = spread
    accents = {_bare(w) for a in b.accents for w in a.split()}
    chunks, cur = [], []
    for i, (token, w) in enumerate(zip(tokens, words)):
        cur.append({"start": frames(start + w.start), "end": frames(start + w.end), "text": token,
                    "accent": _bare(token) in accents})
        size = sum(len(x["text"]) + 1 for x in cur)
        following = len(tokens[i + 1]) if i + 1 < len(tokens) else 0
        ends = re.search(r"[.!?…:,—]$", token) and len(cur) >= 2
        if len(cur) >= CAPTION_WORDS or size + following > CAPTION_CHARS or ends or i == len(tokens) - 1:
            chunks.append(cur)
            cur = []
    out = [{"start": c[0]["start"], "end": 0, "speaker": b.speaker, "words": c} for c in chunks]
    for a, z in zip(out, [*out[1:], None]):
        a["end"] = z["start"] if z else frames(until)
    return out


def _shots(scene: StoryScene, spans: list[tuple[StoryBeat, int, int]], seats: dict[str, tuple[float, float]]) -> list[dict]:
    """Планы сцены: что просил сценарий, плюс автоматическая склейка на длинной реплике."""
    asked: list[tuple[int, str, str]] = []
    main = scene.cast[0].id if scene.cast else ""
    for b, start, end in spans:
        target = b.shot_target or b.speaker or main
        shot = b.shot if seats else "wide"
        view = (shot, "" if shot == "wide" else target)
        if not asked or asked[-1][1:] != view:
            asked.append((start, *view))
        if (end - start) / FPS > MAX_SHOT and seats:
            alt = ("medium", target) if shot in ("wide", "close") else ("wide", "")
            asked.append((start + int((end - start) * 0.52), *alt))
    out = []
    for start, shot, target in asked:
        x, y, zoom = 540.0, float(WIDE_Y), ZOOM["wide"]
        if shot != "wide":
            seat_x, head_y = seats[target]
            zoom = ZOOM[shot]
            # на плане по пояс камера чуть отвёрнута от собеседника, иначе край кадра режет ему лицо
            x, y = seat_x + (540 - seat_x) * (-0.04 if shot == "medium" else 0.1), head_y + (960 - HEAD_AT[shot]) / zoom
        out.append({"start": start, "x": round(x, 1), "y": round(y, 1), "zoom": zoom, "push": PUSH[shot],
                    "name": shot, "target": target})
    return out


def _actors(scene: StoryScene, spans: list[tuple[StoryBeat, int, int]], start: int, cues: list[int]) -> list[dict]:
    """cues — кадр ударного слова каждого бита: на нём входит неожиданный персонаж."""
    crowd = max(2, len(scene.cast))
    out = []
    for c in scene.cast:
        key = {"t": start, "mood": c.mood, "pose": c.pose, "look": LOOKS[c.look], "item": c.item, "wear": c.wear}
        keys = [key]
        for b, a0, z0 in spans:
            for a in (a for a in b.acting if a.id == c.id):
                at = {"start": a0, "middle": a0 + (z0 - a0) // 2, "end": z0 - min(10, (z0 - a0) // 3)}[a.when]
                new = {"mood": a.mood, "pose": a.pose, "look": LOOKS.get(a.look, "same"), "item": a.item, "wear": a.wear}
                key = {**key, "t": at, **{k: v for k, v in new.items() if v != "same"}}
                # смена в самом начале сцены — это и есть исходное состояние
                keys = [key] if at <= start + frames(SCENE_LEAD) and len(keys) == 1 else [*keys, key]
        enter, leave = presence(scene, c.id)
        style, enter_at, leave_at, exit_to = c.enter, start, 0, "none"
        if enter is not None:
            b = spans[enter][0]
            # входящий на чужой реплике появляется на ударном слове; свою реплику он начинает уже в кадре
            on_word = b.accents and b.speaker != c.id and b.effects_at != "end"
            style, enter_at = c.enter if c.enter != "none" else "pop", cues[enter] if on_word else spans[enter][1]
        if leave is not None:
            b, a0, z0 = spans[leave]
            when = next(a.when for a in b.acting if a.id == c.id and a.presence == "leave")
            leave_at, exit_to = {"start": a0, "middle": a0 + (z0 - a0) // 2, "end": z0 - min(10, (z0 - a0) // 3)}[when], EXITS[c.place]
            last = max((k for k in keys if k["t"] <= leave_at), key=lambda k: k["t"])
            keys.append({**last, "t": leave_at, "look": -1 if exit_to == "left" else 1})  # поворачивается к выходу
        out.append({"id": c.id, "x": PLACES[crowd][c.place], "scale": SCALES[crowd], "enter": style, "enterAt": enter_at,
                    "leave": exit_to, "leaveAt": leave_at, "behind": c.behind, "keys": sorted(keys, key=lambda k: k["t"])})
    return out


def build_props(job: Job, plan: StoryPlan) -> dict:
    lines = _lines(plan)
    said = soundtrack.speak(job, lines, plan.language)
    scenes, voices, captions, beats, events = [], [], [], [], []
    levels = {m.label: m.value for m in plan.meters}
    meters = {m.label: [{"t": 0, "value": m.value}] for m in plan.meters}
    t, i = 0.0, 0
    for n, scene in enumerate(plan.scenes):
        scene_start, spans, spoken = frames(t), [], []
        if n:
            events.append(("sfx:whoosh", -1, t - 0.22))
        t += SCENE_LEAD if n else 0.1
        if any(c.id == scene.beats[0].speaker and c.enter in ("left", "right") and presence(scene, c.id)[0] is None for c in scene.cast):
            t += WALK_IN
        for k, b in enumerate(scene.beats):
            words = said.get(i, [])
            dur = words[-1].end + LINE_GAP + max(0.0, b.pause) if words else max(SILENT_BEAT_MIN, b.pause)
            a0 = scene_start if k == 0 else frames(t)
            z0 = frames(t + dur)
            spans.append((b, a0, z0))
            if words:
                spoken.append((b, words, t, dur))
                events.append(("voice", i, t))
                voices.append({"start": frames(t), "end": z0, "speaker": b.speaker or NARRATOR,
                               "amp": soundtrack.envelope(job.p(f"line_{i:02d}.mp3"), z0 / FPS - t)})
            mid = _effects_time(b, words, t, dur)
            for m in b.meters:
                meters[m.label].append({"t": frames(mid), "value": m.value})
                if abs(m.value - levels[m.label]) >= METER_STEP:
                    events.append(("sfx:ding" if m.value > levels[m.label] else "sfx:drop", i, mid))
                levels[m.label] = m.value
            if b.badge:
                events.append(("sfx:pop", i, mid))
            if b.burst != "none":
                events.append((f"sfx:{BURST_SOUND[b.burst]}", i, mid))
            beats.append({"start": a0, "end": z0, "speaker": b.speaker if words else "", "effects": frames(mid)})
            t += dur
            i += 1
        if n == len(plan.scenes) - 1:
            t += TAIL
        end = frames(t)
        spans[-1] = (spans[-1][0], spans[-1][1], end)
        actors = _actors(scene, spans, scene_start, [x["effects"] for x in beats[-len(scene.beats):]])
        seats = {a["id"]: (a["x"], (BEHIND if a["behind"] else GROUND) - HEAD * a["scale"]) for a in actors}
        shots = _shots(scene, spans, seats)
        bubbles = []
        for b, words, at, dur in spoken:
            # свою реплику персонаж говорит в облачке; на крупном плане оно закрыло бы лицо — там субтитры
            if b.speaker and b.shot != "close" and len(b.line) <= BUBBLE_CHARS:
                bubbles.append({"start": frames(at), "end": frames(at + dur), "actor": b.speaker, "text": b.line,
                                "shout": b.line.rstrip().endswith("!")})
            else:
                captions += _captions(b, words, at, at + dur)
        here = beats[-len(scene.beats):]
        scenes.append({
            "start": scene_start, "end": end, "set": scene.set, "time": scene.time, "actors": actors, "shots": shots,
            "bubbles": bubbles,
            "badges": [{"start": x["effects"], "end": min(end, x["effects"] + frames(BADGE_SECONDS)), "text": b.badge,
                        "color": TONES[b.badge_tone],
                        # облачко занимает верх кадра — наклейка уходит вниз, на свободное место субтитров
                        "low": any(u["start"] < x["effects"] + frames(BADGE_SECONDS) and u["end"] > x["effects"] for u in bubbles)} for b, x in zip(scene.beats, here) if b.badge],
            "bursts": [{"start": x["effects"], "kind": b.burst, "actor": b.burst_target or b.speaker or (scene.cast[0].id if scene.cast else "")}
                       for b, x in zip(scene.beats, here) if b.burst != "none"],
        })
    # Титул закрывает верх кадра, поэтому в это время говорит рассказчик, а не облачка
    props = {
        "style": "story",
        "durationInFrames": frames(t), "fps": settings.skit_fps,
        "title": plan.title, "titleEnd": frames(TITLE_SECONDS), "accent": ACCENT,
        "looks": [_look(c) for c in plan.characters],
        "scenes": scenes, "voices": voices, "captions": captions,
        "meters": [{"label": m.label, "color": m.color, "icon": m.icon, "keys": meters[m.label]} for m in plan.meters],
        # для самопроверки: сквозной список планов и битов
        "shots": [{"start": s["start"], "name": s["name"], "target": s["target"]} for x in scenes for s in x["shots"]],
        "beats": beats,
    }
    job.state["events"] = events
    job.state["duration"] = frames(t) / FPS
    job.save()
    return props


def _look(c) -> dict:
    d = c.model_dump(exclude={"voice", "name"})
    d["hairColor"] = d.pop("hair_color")
    return d


# ---------- самопроверка ----------

def measure(plan: StoryPlan, props: dict, stills: list[review.Still]) -> list[str]:
    notes = review.measure_frames(props, stills)
    for n, (scene, s) in enumerate(zip(plan.scenes, props["scenes"])):
        seconds = (s["end"] - s["start"]) / FPS
        if seconds > 15:
            notes.append(f"Сцена {n}: {seconds:.0f} с в одной декорации, это долго.")
    sets = [(s.set, s.time) for s in plan.scenes]
    notes += [f"Сцены {n} и {n + 1}: одна и та же декорация подряд." for n, (a, b) in enumerate(zip(sets, sets[1:])) if a == b]
    return notes


def apply(plan: StoryPlan, verdict: StoryReview) -> int:
    """Вносит правки Claude. Бит, который сломал бы историю, отбрасывается."""
    changed = 0
    flat = [(s, k) for s in plan.scenes for k in range(len(s.beats))]
    for fix in verdict.fixes:
        if not 0 <= fix.beat_index < len(flat):
            continue
        scene, k = flat[fix.beat_index]
        old = scene.beats[k]
        if fix.beat == old:
            continue
        scene.beats[k] = fix.beat
        broken = problems_in(plan)
        if broken:
            scene.beats[k] = old
            log(f"  бит {fix.beat_index}: правка отклонена ({broken[0]})")
            continue
        changed += 1
        log(f"  бит {fix.beat_index}: {fix.problem}")
    return changed


def _judge(plan: StoryPlan, stills: list[review.Still], notes: list[str]) -> StoryReview:
    from . import brain

    return brain.review_story(plan, stills, notes)


RULES = review.Rules(beats=beats_of, measure=measure, judge=_judge, apply=apply)


# ---------- конвейер ----------

def create(prompt: str, duration: int = 50, language: str = "ru", plan_file: Path | None = None,
           as_is: bool = False) -> Job:
    if plan_file:
        plan = StoryPlan.model_validate_json(Path(plan_file).read_text("utf-8"))
        log(f"Сценарий истории из файла: «{plan.title}», сцен: {len(plan.scenes)}")
    elif settings.has_claude:
        from . import brain

        progress(stage="script")
        plan = brain.plan_story(prompt, duration, language, as_is)
    else:
        raise SystemExit("Сценарий писать некому: нет ни ANTHROPIC_API_KEY, ни Claude Code. "
                         "Можно передать готовый сценарий через --plan (см. CLAUDE.md).")
    job = new_job(plan.title)
    job.p("plan.json").write_text(plan.model_dump_json(indent=2), "utf-8")
    job.state.update({"prompt": prompt, "style": "story", "as_is": as_is})
    job.save()
    return job


def _load(job: Job) -> StoryPlan:
    plan = StoryPlan.model_validate_json(job.p("plan.json").read_text("utf-8"))
    broken = problems_in(plan)
    if broken:
        raise SystemExit("Ошибки в сценарии: " + "; ".join(broken))
    return plan


def preview(job: Job) -> Path:
    plan = _load(job)
    log(f"Задача: {job.dir}")
    _, notes, sheet = review.snapshot(job, plan, build_props(job, plan), 0, RULES)
    for n in notes:
        log(f"  замечено: {n}")
    return sheet


def render(job: Job) -> Path:
    t0 = time.monotonic()
    plan = _load(job)
    log(f"Задача: {job.dir}")
    progress(stage="voice", job=job.dir.name)
    props = review.run(job, plan, lambda p: build_props(job, p), RULES)
    soundtrack.render_video(job, props)
    return soundtrack.finish(job, _lines(plan), plan.music_mood, plan.caption, plan.hashtags, t0)
