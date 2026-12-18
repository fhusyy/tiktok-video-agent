"""Claude без API-ключа: запрос уходит в установленный Claude Code (`claude -p`), по подписке пользователя.

Текст запроса идёт через stdin, а не аргументами: в нём кавычки и переводы строк, а на Windows `claude` — это .cmd."""
from __future__ import annotations

import base64
import json
import os
import subprocess
import tempfile
from pathlib import Path

from pydantic import BaseModel, ValidationError

from .config import settings
from .log import log

TIMEOUT = 900
ATTEMPTS = 2


def _as_text(content, folder: Path) -> str:
    """Блоки запроса → текст; картинки сохраняются рядом, Claude открывает их инструментом Read."""
    if isinstance(content, str):
        return content
    parts = []
    for n, block in enumerate(content):
        if block["type"] == "image":
            name = f"frame_{n:03d}.jpg"
            (folder / name).write_bytes(base64.b64decode(block["source"]["data"]))
            parts.append(f"[кадр в файле {name}, открой его инструментом Read]")
        else:
            parts.append(block["text"])
    return "\n\n".join(parts)


def _ask(prompt: str, folder: Path) -> str:
    env = {k: v for k, v in os.environ.items() if not (k == "ANTHROPIC_API_KEY" and not v.strip())}
    r = subprocess.run(
        [settings.claude_cli, "-p", "--output-format", "json", "--system-prompt-file", "system.txt", "--tools", "Read",
         "--strict-mcp-config", "--no-session-persistence", "--model", settings.claude_model],
        cwd=folder, env=env, input=prompt, capture_output=True, text=True, encoding="utf-8", errors="replace",
        timeout=TIMEOUT)
    try:
        answer = json.loads(r.stdout)
    except json.JSONDecodeError:
        raise RuntimeError(f"Claude Code не ответил (код {r.returncode}): {(r.stderr or r.stdout)[-600:]}") from None
    if answer.get("is_error"):
        raise RuntimeError(f"Claude Code: {answer.get('result', 'ошибка без описания')}")
    return answer["result"]


def parse[T: BaseModel](output_format: type[T], system: str, content) -> T:
    """Один типизированный ответ. Если JSON не прошёл проверку, Claude видит ошибку и исправляет его."""
    with tempfile.TemporaryDirectory(prefix="videoagent-", ignore_cleanup_errors=True) as tmp:
        folder = Path(tmp)
        (folder / "system.txt").write_text(system, "utf-8")
        schema = json.dumps(output_format.model_json_schema(), ensure_ascii=False)
        prompt = (f"{_as_text(content, folder)}\n\nОтветь одним JSON-объектом по этой схеме, без пояснений "
                  f"и без markdown:\n{schema}")
        problem = ""
        for _ in range(ATTEMPTS):
            text = _ask(prompt + problem, folder)
            try:
                return output_format.model_validate_json(text[text.find("{"):text.rfind("}") + 1])
            except ValidationError as e:
                log("  ответ Claude не по схеме, прошу исправить")
                problem = f"\n\nТвой прошлый ответ:\n{text}\n\nОн не прошёл проверку:\n{e}\nПришли исправленный JSON."
        raise RuntimeError("Claude Code дважды ответил не по схеме")
