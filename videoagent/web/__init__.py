"""Локальная страница агента: тема → прогресс → готовый ролик, плюс выбор голосов.

Сервер слушает только этот компьютер (127.0.0.1) и запускает ту же командную строку отдельным процессом,
поэтому упавший или остановленный ролик не роняет страницу."""
from __future__ import annotations

import hashlib
import json
import mimetypes
import os
import re
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from .. import voices
from ..config import ROOT, settings
from ..log import PROGRESS_MARK, log

PAGE = Path(__file__).with_name("index.html")
EXAMPLES = ROOT / "examples"
SAMPLES = settings.jobs_dir / ".samples"
SAMPLE_TEXT = {
    "boy": "Девять?! У меня бюджет ноль!",
    "male": "Я только на минутку открыл ноутбук. Честно!", "deep": "Не открывай. Он увидит, что ты прочитал.",
    "female": "Подожди. Ты правда это отправил?", "cute": "Ура! Я уже всё нажал за тебя!",
    "robot": "Спокойно. Я ответил вежливо и уверенно.", "woman": "Помой посуду, в конце концов!",
    "narrator": "Твой друг проснулся и понял: он стал нейросетью.",
}
PLACES = {"cozy_room": "уютная комната", "night_room": "ночная комната", "office": "офис днём", "kitchen": "кухня", "street": "уличное кафе"}
SERVED = re.compile(r"(final\.mp4|cover\.jpg|review/round_\d+/(sheet\.jpg|frame_\d+\.png))")
JOB_NAME = re.compile(r"\d{8}-\d{6}-[\w-]+")
LOG_LINES = 200
STEPS = {"doc": ["voice", "images", "render", "mix"], "skit": ["voice", "review", "render", "mix"],
         "story": ["voice", "review", "render", "mix"]}
KINDS = {"story": "мультик", "skit": "3D-сценка"}   # готовые сценарии: examples/<имя>.<стиль>.json
CHUNK = 256 * 1024
PROMPT_CHARS = 12_000   # готовый сценарий бывает длинным, а командная строка Windows — не больше 32 тысяч знаков
TITLE_CHARS = 70


class BadRequest(Exception):
    pass


class Run:
    """Один запуск агента: процесс, текущий шаг, доля рендера, журнал."""

    def __init__(self, title: str, args: list[str], steps: list[str], job: str):
        self.title, self.steps, self.job = title, steps, job
        self.stage, self.share, self.error = steps[0], 0.0, ""
        self.started, self.finished = time.time(), 0.0
        self.lines: list[str] = []
        self.stopped = False
        env = {**os.environ, "VA_PROGRESS": "1", "PYTHONUTF8": "1", "PYTHON_COLORS": "0"}
        self.process = subprocess.Popen([sys.executable, "-m", "videoagent", *args], cwd=ROOT, env=env,
                                        stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True,
                                        encoding="utf-8", errors="replace", start_new_session=os.name != "nt")
        threading.Thread(target=self._watch, daemon=True).start()

    def _watch(self) -> None:
        for line in self.process.stderr:
            if line.startswith(PROGRESS_MARK):
                event = json.loads(line[len(PROGRESS_MARK):])
                self.stage, self.share = event.get("stage", self.stage), event.get("share", 0.0)
                self.job = event.get("job", self.job)
            elif line.strip():
                self.lines = [*self.lines, line.rstrip()][-LOG_LINES:]
        code = self.process.wait()
        if code and not self.stopped:
            self.error = self.lines[-1] if self.lines else f"процесс завершился с кодом {code}"
        self.finished = time.time()

    @property
    def active(self) -> bool:
        return not self.finished

    def stop(self) -> None:
        self.stopped = True
        if os.name == "nt":  # вместе с процессом останавливаются его node и браузер рендера
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(self.process.pid)], capture_output=True)
        else:
            os.killpg(self.process.pid, 15)

    def view(self) -> dict:
        frames = []
        if JOB_NAME.fullmatch(self.job):
            rounds = sorted((settings.jobs_dir / self.job / "review").glob("round_[1-9]*"))
            frames = [f"{rounds[-1].relative_to(settings.jobs_dir / self.job).as_posix()}/{f.name}"
                      for f in sorted(rounds[-1].glob("frame_*.png"))] if rounds else []
        return {
            "title": self.title, "job": self.job, "steps": self.steps, "stage": self.stage, "share": self.share,
            "error": self.error, "active": self.active, "stopped": self.stopped, "frames": frames,
            "log": self.lines[-40:], "started": self.started,
            "seconds": round((self.finished or time.time()) - self.started),
        }


_lock = threading.Lock()
_run: Run | None = None


def _start(title: str, args: list[str], steps: list[str], job: str = "") -> None:
    global _run
    with _lock:
        if _run and _run.active:
            raise BadRequest("Уже снимается другой ролик. Дождитесь его или остановите.")
        _run = Run(title, args, steps, job)


def _read_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text("utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def _jobs() -> list[dict]:
    found = []
    for d in sorted(settings.jobs_dir.glob("2*"), reverse=True):
        plan, state = _read_json(d / "plan.json"), _read_json(d / "state.json")
        if not plan or not JOB_NAME.fullmatch(d.name):
            continue
        final = d / "final.mp4"
        ready = final.exists() and bool(state.get("final"))
        found.append({
            "id": d.name, "title": plan.get("title", d.name), "ready": ready,
            "style": state.get("style", "doc"), "caption": state.get("caption", ""),
            "seconds": round(state.get("duration") or sum(state.get("durations", []))),
            # метка времени в адресе: пересобранный ролик не берётся из кэша браузера
            "version": int(final.stat().st_mtime) if ready else 0, "published": bool(state.get("tiktok")),
        })
    return found


def _state() -> dict:
    chosen = voices.overrides()
    return {
        "brain": "api" if settings.anthropic_api_key else "cli" if settings.claude_cli else "",
        "tiktok": settings.tiktok_token_file.exists(),
        "run": _run.view() if _run else None,
        "jobs": _jobs(),
        "places": PLACES,
        "examples": [{"file": f.name, "title": _read_json(f).get("title", f.stem), "kind": name}
                     for kind, name in KINDS.items() for f in sorted(EXAMPLES.glob(f"*.{kind}.json"))],
        # страница сейчас про русские ролики: показываем того диктора, который реально прозвучит по-русски
        "roles": [{"id": i, "title": r.title, "voice": chosen.get(i) or voices.voice_for(i, "ru")} for i, r in voices.ROLES.items()],
        "catalog": voices.CATALOG,
    }


def _make(body: dict) -> None:
    example = body.get("example")
    if example:
        file = EXAMPLES / str(example)
        kind = next((k for k in KINDS if file.name.endswith(f".{k}.json")), "")
        if file.parent != EXAMPLES or not kind or not file.exists():
            raise BadRequest("Нет такого сценария.")
        return _start(_read_json(file).get("title", file.stem), ["make", "--plan", str(file)], STEPS[kind])
    text, style, seconds = _wanted(body)
    idea, as_is = body.get("idea") or {}, bool(body.get("as_is"))
    title = str(idea.get("title") or text).splitlines()[0]
    if idea:
        text = f"{text}\n\nЧеловек выбрал этот сюжет, держись его:\n{title}\n{str(idea.get('plot', '')).strip()}"
    _start(title if len(title) <= TITLE_CHARS else title[:TITLE_CHARS].rsplit(" ", 1)[0] + "…",
           ["make", "--style", style, "--duration", str(seconds), *(["--as-is"] if as_is else []), "--", text],
           ["script", *STEPS[style]])


def _wanted(body: dict) -> tuple[str, str, int]:
    """Что человек просит: текст с местом действия, стиль, длительность."""
    prompt = str(body.get("prompt", "")).strip()[:PROMPT_CHARS]
    if not prompt:
        raise BadRequest("Напишите, о чём ролик.")
    if not settings.has_claude:
        raise BadRequest("Сценарий писать некому: нужен ключ Claude API или установленный Claude Code.")
    style = body.get("style") if body.get("style") in STEPS else "story"
    place = PLACES.get(body.get("place", ""))
    text = f"{prompt}\nМесто действия: {place}." if place and style == "skit" else prompt
    return text, style, min(90, max(15, int(body.get("seconds", 35))))


def _ideas(body: dict) -> dict:
    """Варианты сюжета на выбор. Отвечает сразу, без отдельного процесса: это один запрос к Claude."""
    from .. import brain

    text, style, seconds = _wanted(body)
    avoid = [str(t)[:200] for t in body.get("avoid", [])][-20:]
    options = brain.suggest_ideas(text, style, seconds, str(body.get("wish", "")).strip()[:500], avoid)
    if not options:
        raise BadRequest("Claude не предложил ни одного варианта. Попробуйте описать тему иначе.")
    return {"options": [o.model_dump() for o in options]}


def _job_dir(name: str) -> Path:
    d = settings.jobs_dir / name
    if not JOB_NAME.fullmatch(name) or not d.is_dir():
        raise BadRequest("Нет такого ролика.")
    return d


def _resume(body: dict) -> None:
    d = _job_dir(str(body.get("job", "")))
    steps = STEPS[_read_json(d / "state.json").get("style", "doc")]
    _start(_read_json(d / "plan.json").get("title", d.name), ["resume", str(d)], steps, d.name)


def _publish(body: dict) -> None:
    d = _job_dir(str(body.get("job", "")))
    if not settings.tiktok_token_file.exists():
        raise BadRequest("TikTok не подключён: выполните python -m videoagent auth.")
    _start(_read_json(d / "plan.json").get("title", d.name), ["publish", str(d), "--mode", "draft"], ["publish"],
           d.name)


def _stop(_: dict) -> None:
    if _run and _run.active:
        _run.stop()


def _choose_voice(body: dict) -> None:
    try:
        voices.choose(str(body.get("role")), str(body.get("voice")))
    except ValueError as e:
        raise BadRequest(str(e)) from None


ACTIONS = {"/api/make": _make, "/api/ideas": _ideas, "/api/resume": _resume, "/api/publish": _publish, "/api/stop": _stop,
           "/api/voice": _choose_voice}


def _sample(role: str, voice: str) -> Path:
    """Проба голоса: ровно так, как роль прозвучит в ролике, вместе с обработкой."""
    from .. import editor, pronounce
    from ..providers import tts

    if role not in voices.ROLES or voice not in voices.CATALOG:
        raise BadRequest("Нет такого голоса.")
    rate, pitch = voices.prosody(role, "neutral")
    fx = voices.effects(role, "neutral")
    key = hashlib.sha256("|".join((SAMPLE_TEXT[role], voice, rate, pitch, fx)).encode()).hexdigest()[:16]
    out = SAMPLES / f"{key}.mp3"
    if not out.exists():
        SAMPLES.mkdir(parents=True, exist_ok=True)
        raw, ready = SAMPLES / f"{key}.{threading.get_ident()}.raw.mp3", SAMPLES / f"{key}.{threading.get_ident()}.mp3"
        tts.speak_lines([tts.Line(pronounce.say(SAMPLE_TEXT[role]), raw, voice, rate, pitch)])
        editor.ffmpeg(["-i", str(raw), "-af", f"{fx},loudnorm=I=-16:TP=-1.5", "-ar", "48000", "-b:a", "128k",
                       str(ready)], timeout=60)
        raw.unlink()
        ready.replace(out)
    return out


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args) -> None:
        pass

    def _local(self) -> bool:
        """Страница только для этого компьютера: чужой сайт не может обратиться к ней под своим именем."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        origin = self.headers.get("Origin")
        return host in ("127.0.0.1", "localhost") and (not origin or urlsplit(origin).netloc == self.headers["Host"])

    def _send(self, data: bytes, kind: str, status: int = 200) -> None:
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _json(self, data: dict, status: int = 200) -> None:
        self._send(json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8", status)

    def _file(self, path: Path) -> None:
        """Файл с поддержкой Range: без неё браузер не перематывает видео."""
        size = path.stat().st_size
        asked = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        start, end = 0, size - 1
        if asked and any(asked.groups()):
            first, last = asked.groups()
            start = int(first) if first else max(0, size - int(last))
            end = min(int(last), size - 1) if first and last else size - 1
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                return self.end_headers()
        self.send_response(206 if asked else 200)
        self.send_header("Content-Type", mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if asked:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        with path.open("rb") as f:
            f.seek(start)
            left = end - start + 1
            while left > 0 and (chunk := f.read(min(CHUNK, left))):
                self.wfile.write(chunk)
                left -= len(chunk)

    def do_GET(self) -> None:
        if not self._local():
            return self._json({"error": "Страница доступна только с этого компьютера."}, 403)
        url = urlsplit(self.path)
        path = unquote(url.path)
        try:
            if path == "/":
                return self._send(PAGE.read_bytes(), "text/html; charset=utf-8")
            if path == "/api/state":
                return self._json(_state())
            if path == "/api/sample":
                q = parse_qs(url.query)
                return self._file(_sample(q.get("role", [""])[0], q.get("voice", [""])[0]))
            if path.startswith("/files/"):
                job, _, name = path.removeprefix("/files/").partition("/")
                file = _job_dir(job) / name
                if SERVED.fullmatch(name) and file.is_file():
                    return self._file(file)
            self._json({"error": "Такой страницы нет."}, 404)
        except BadRequest as e:
            self._json({"error": str(e)}, 400)
        except ConnectionError:
            self.close_connection = True  # браузер закрыл вкладку или перемотал видео
        except Exception as e:
            log(f"Ошибка страницы: {e}")
            self._json({"error": f"Не получилось: {e}"}, 500)

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(min(length, 100_000))
        action = ACTIONS.get(self.path)
        if not self._local() or self.headers.get_content_type() != "application/json":
            return self._json({"error": "Запрос не с этой страницы."}, 403)
        if not action:
            return self._json({"error": "Такого действия нет."}, 404)
        try:
            answer = action(json.loads(raw or b"{}"))
            self._json(_state() if answer is None else answer)
        except (BadRequest, ValueError) as e:
            self._json({"error": str(e)}, 400)
        except ConnectionError:
            self.close_connection = True  # человек не дождался вариантов и ушёл
        except Exception as e:
            log(f"Ошибка страницы: {e}")
            self._json({"error": f"Не получилось: {e}"}, 500)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != "nt"  # на Windows этот флаг пускает на один порт два сервера сразу


def serve(port: int, open_browser: bool = True) -> None:
    try:
        server = Server(("127.0.0.1", port), Handler)
    except OSError:
        raise SystemExit(f"Порт {port} занят: страница уже открыта или нужен другой порт (--port).") from None
    address = f"http://localhost:{port}"
    log(f"Страница открыта: {address} (остановить — Ctrl+C)")
    if open_browser:
        webbrowser.open(address)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        _stop({})
