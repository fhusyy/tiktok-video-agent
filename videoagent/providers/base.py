"""Цепочка провайдеров: пробуем по очереди, при ошибке или отсутствии ключа — следующий."""
from __future__ import annotations

import time
from typing import Callable, Protocol, TypeVar

import requests

from ..log import log

T = TypeVar("T")


class Provider(Protocol):
    name: str

    def available(self) -> bool: ...


def run_chain(providers: list, call: Callable[[object], T], what: str) -> tuple[T, str]:
    errors = []
    for p in providers:
        if not p.available():
            continue
        try:
            return call(p), p.name
        except Exception as e:  # провайдер упал — пробуем следующий
            log(f"  {what}: {p.name} не справился ({e}); пробую следующий")
            errors.append(f"{p.name}: {e}")
    raise RuntimeError(f"{what}: все провайдеры отказали: {errors}")


def http(method: str, url: str, *, retries: int = 3, timeout: int = 120, retry_on: tuple[int, ...] = (429,),
         backoff: float = 3, **kw) -> requests.Response:
    """HTTP с повторами на 429/5xx и сетевые ошибки."""
    last: Exception | None = None
    for attempt in range(retries):
        try:
            r = requests.request(method, url, timeout=timeout, **kw)
            if r.status_code in retry_on or r.status_code >= 500:
                raise requests.HTTPError(f"HTTP {r.status_code}: {r.text[:200]}")
            r.raise_for_status()
            return r
        except requests.RequestException as e:
            last = e
            if isinstance(e, requests.HTTPError) and e.response is not None and 400 <= e.response.status_code < 500 \
                    and e.response.status_code not in retry_on:
                break
            time.sleep(backoff * (attempt + 1))
    raise RuntimeError(str(last))
