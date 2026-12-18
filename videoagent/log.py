"""Сообщения о ходе работы: строки для человека и, если агента запустила страница, прогресс для неё."""
from __future__ import annotations

import json
import os
import sys
import time

_start = time.monotonic()
PROGRESS_MARK = "@progress "
_for_page = os.environ.get("VA_PROGRESS") == "1"


def log(msg: str) -> None:
    t = time.monotonic() - _start
    print(f"[{t:6.1f}s] {msg}", file=sys.stderr, flush=True)


def progress(**data) -> None:
    """Шаг конвейера для страницы: stage (script/voice/review/render/mix/done), share 0..1, job — папка задачи."""
    if _for_page:
        print(PROGRESS_MARK + json.dumps(data, ensure_ascii=False), file=sys.stderr, flush=True)
