"""Командная строка агента.

  python -m videoagent make "промпт" [--duration 40] [--lang ru] [--publish draft|direct]
  python -m videoagent make "промпт" --style skit     # 3D-сценка с персонажами вместо документалки
  python -m videoagent make "промпт" --style story    # рисованный мультфильм-история с рассказчиком
  python -m videoagent ideas "тема" --style story      # развернуть общую тему в несколько сюжетов на выбор
  python -m videoagent make "готовый сценарий" --as-is # снять ровно по тексту, ничего не переписывая
  python -m videoagent make --plan plan.json         # сценарий уже готов (например, его написал Claude Code)
  python -m videoagent preview plan.json              # раскадровка сценки или истории за минуту, без рендера
  python -m videoagent resume jobs/<папка>             # продолжить упавшую задачу
  python -m videoagent ui                              # страница в браузере: тема → прогресс → ролик
  python -m videoagent auth                            # один раз: подключить TikTok-аккаунт
  python -m videoagent publish jobs/<папка> [--mode draft|direct] [--privacy SELF_ONLY]
  python -m videoagent auto --niche "загадки истории" --count 3 [--publish draft]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import pipeline, skit, story
from .config import settings
from .log import log


STYLES = {"doc": pipeline, "skit": skit, "story": story}


def _style_of(plan: Path) -> str:
    """Формат готового сценария определяет стиль сам: у скетча есть биты, у истории — сцены с составом персонажей."""
    data = json.loads(plan.read_text("utf-8"))
    if "beats" in data:
        return "skit"
    return "story" if "characters" in data else "doc"


def _maker(job: pipeline.Job):
    return STYLES[job.state.get("style", "doc")]


def _publish(job: pipeline.Job, mode: str, privacy: str | None) -> None:
    from .publisher import tiktok

    result = tiktok.publish(job.p(job.state["final"]), job.state["caption"], mode=mode, privacy=privacy)
    job.state["tiktok"] = result
    job.save()
    log(f"TikTok: {result}")


def _make(prompt: str, duration: int, lang: str, style: str, plan: Path | None, as_is: bool = False) -> pipeline.Job:
    maker = STYLES[_style_of(plan) if plan else style]
    job = maker.create(prompt, duration, lang, plan, as_is)
    maker.render(job)
    return job


def main(argv: list[str] | None = None) -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(prog="videoagent", description="ИИ-агент: промпт → готовый ролик → TikTok")
    sub = ap.add_subparsers(dest="cmd", required=True)

    mk = sub.add_parser("make", help="сделать ролик по промпту")
    mk.add_argument("prompt", nargs="?", default="")
    mk.add_argument("--duration", type=int, default=40)
    mk.add_argument("--lang", default="ru", choices=["ru", "en"])
    mk.add_argument("--style", default="doc", choices=[*STYLES],
                    help="doc — документалка из ИИ-кадров с диктором; skit — 3D-сценка с персонажами; "
                         "story — рисованный мультфильм-история с рассказчиком")
    mk.add_argument("--as-is", action="store_true", help="в промпте готовый сценарий: снять его дословно")
    mk.add_argument("--plan", type=Path, help="готовый plan.json вместо генерации сценария")
    mk.add_argument("--publish", choices=["draft", "direct"])
    mk.add_argument("--privacy", help="для direct: PUBLIC_TO_EVERYONE / MUTUAL_FOLLOW_FRIENDS / SELF_ONLY")

    ideas = sub.add_parser("ideas", help="развернуть тему в несколько сюжетов на выбор")
    ideas.add_argument("topic")
    ideas.add_argument("--duration", type=int, default=50)
    ideas.add_argument("--style", default="story", choices=[*STYLES])
    ideas.add_argument("--wish", default="", help="пожелание: «смешнее», «без мамы»")

    rs = sub.add_parser("resume", help="продолжить задачу")
    rs.add_argument("job", type=Path)

    pv = sub.add_parser("preview", help="раскадровка сценки или истории без полного рендера")
    pv.add_argument("source", type=Path, help="сценарий .json или папка задачи jobs/<id>")

    ui = sub.add_parser("ui", help="страница в браузере: тема, прогресс, готовые ролики, голоса")
    ui.add_argument("--port", type=int, default=8770)
    ui.add_argument("--no-browser", action="store_true", help="не открывать браузер")

    sub.add_parser("auth", help="подключить TikTok-аккаунт (OAuth)")

    pb = sub.add_parser("publish", help="опубликовать готовый ролик")
    pb.add_argument("job", type=Path)
    pb.add_argument("--mode", default="draft", choices=["draft", "direct"])
    pb.add_argument("--privacy")

    au = sub.add_parser("auto", help="контент-завод: сам придумывает темы и делает ролики")
    au.add_argument("--niche", required=True)
    au.add_argument("--count", type=int, default=1)
    au.add_argument("--duration", type=int, default=40)
    au.add_argument("--style", default="doc", choices=[*STYLES])
    au.add_argument("--lang", default="ru", choices=["ru", "en"])
    au.add_argument("--publish", choices=["draft", "direct"])
    au.add_argument("--privacy")

    a = ap.parse_args(argv)

    if a.cmd == "make":
        if not a.prompt and not a.plan:
            ap.error("нужен промпт или --plan")
        job = _make(a.prompt, a.duration, a.lang, a.style, a.plan, a.as_is)
        if a.publish:
            _publish(job, a.publish, a.privacy)
        print(job.p("final.mp4"))
    elif a.cmd == "ideas":
        from . import brain

        if not settings.has_claude:
            raise SystemExit("Придумывать некому: нужен ANTHROPIC_API_KEY или установленный Claude Code.")
        for n, idea in enumerate(brain.suggest_ideas(a.topic, a.style, a.duration, a.wish), 1):
            print(f"{n}. {idea.title} ({idea.tone})\n   {idea.plot}\n")
    elif a.cmd == "resume":
        job = pipeline.Job(a.job)
        _maker(job).render(job)
        print(job.p("final.mp4"))
    elif a.cmd == "preview":
        style = pipeline.Job(a.source).state.get("style", "doc") if a.source.is_dir() else _style_of(a.source)
        maker = STYLES[style]
        if maker is pipeline:
            raise SystemExit("Раскадровка есть только у сценок и историй.")
        print(maker.preview(pipeline.Job(a.source) if a.source.is_dir() else maker.create("", plan_file=a.source)))
    elif a.cmd == "ui":
        from . import web

        web.serve(a.port, open_browser=not a.no_browser)
    elif a.cmd == "auth":
        from .publisher import tiktok

        tiktok.authorize()
    elif a.cmd == "publish":
        job = pipeline.Job(a.job)
        _publish(job, a.mode, a.privacy)
    elif a.cmd == "auto":
        from . import brain

        if not settings.has_claude:
            raise SystemExit("Режиму auto нужен ANTHROPIC_API_KEY или Claude Code: темы придумывает Claude.")
        history_file = settings.jobs_dir / "topics_history.json"
        history = json.loads(history_file.read_text("utf-8")) if history_file.exists() else []
        topics = brain.suggest_topics(a.niche, a.count, history[-50:])
        for topic in topics:
            log(f"Тема: {topic}")
            try:
                job = _make(topic, a.duration, a.lang, a.style, None)
                if a.publish:
                    _publish(job, a.publish, a.privacy)
            except Exception as e:  # одна неудачная тема не должна останавливать завод
                log(f"Тема пропущена из-за ошибки: {e}")
            history.append(topic)
            history_file.write_text(json.dumps(history, ensure_ascii=False, indent=1), "utf-8")


if __name__ == "__main__":
    main()
