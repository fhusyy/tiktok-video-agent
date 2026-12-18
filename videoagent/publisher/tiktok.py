"""Публикация в TikTok через официальный Content Posting API.

Два режима:
  draft  — ролик падает во «Входящие» TikTok-приложения, человек жмёт «Опубликовать» (scope video.upload).
           Работает и для неаудированного приложения.
  direct — сразу публикуется (scope video.publish). Пока приложение не прошло аудит TikTok,
           доступна только приватность SELF_ONLY («только я»).

Авторизация — OAuth 2.0 для десктопа (PKCE, редирект на localhost), выполняется один раз командой `auth`,
дальше токен обновляется сам.
"""
from __future__ import annotations

import hashlib
import http.server
import json
import math
import secrets
import threading
import time
import urllib.parse
import webbrowser
from pathlib import Path

import requests

from ..config import settings
from ..log import log

API = "https://open.tiktokapis.com"
SCOPES = "user.info.basic,video.upload,video.publish"
MB = 1024 * 1024


# ---------- OAuth ----------

def _save_token(tok: dict) -> None:
    tok["obtained_at"] = int(time.time())
    settings.tiktok_token_file.write_text(json.dumps(tok, indent=2), "utf-8")


def _token_request(data: dict) -> dict:
    r = requests.post(f"{API}/v2/oauth/token/", data={
        "client_key": settings.tiktok_client_key,
        "client_secret": settings.tiktok_client_secret,
        **data,
    }, headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=30)
    tok = r.json()
    if "access_token" not in tok:
        raise RuntimeError(f"TikTok не выдал токен: {tok}")
    return tok


def authorize() -> None:
    if not (settings.tiktok_client_key and settings.tiktok_client_secret):
        raise SystemExit("Заполните TIKTOK_CLIENT_KEY и TIKTOK_CLIENT_SECRET в .env (см. README).")
    verifier = secrets.token_urlsafe(64)[:96]
    challenge = hashlib.sha256(verifier.encode()).hexdigest()  # у TikTok для десктопа — hex, не base64url
    state = secrets.token_urlsafe(16)
    redirect = settings.tiktok_redirect_uri
    url = "https://www.tiktok.com/v2/auth/authorize/?" + urllib.parse.urlencode({
        "client_key": settings.tiktok_client_key,
        "response_type": "code",
        "scope": SCOPES,
        "redirect_uri": redirect,
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    })

    result: dict = {}
    parsed = urllib.parse.urlparse(redirect)

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query))
            if "code" in q or "error" in q:
                result.update(q)
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write("Готово, окно можно закрыть.".encode())

        def log_message(self, *a):
            pass

    srv = http.server.HTTPServer((parsed.hostname or "localhost", parsed.port or 80), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    print(f"Откройте в браузере и разрешите доступ:\n{url}\n")
    webbrowser.open(url)
    deadline = time.time() + 300
    while not result and time.time() < deadline:
        time.sleep(0.5)
    srv.shutdown()
    if not result:
        raise SystemExit("Не дождался ответа от TikTok за 5 минут.")
    if "error" in result:
        raise SystemExit(f"TikTok вернул ошибку: {result}")
    if result.get("state") != state:
        raise SystemExit("state не совпал — ответ отброшен.")
    tok = _token_request({"code": result["code"], "grant_type": "authorization_code",
                          "redirect_uri": redirect, "code_verifier": verifier})
    _save_token(tok)
    print(f"TikTok подключён (scope: {tok.get('scope')}). Токен сохранён в {settings.tiktok_token_file.name}.")


def access_token() -> str:
    f = settings.tiktok_token_file
    if not f.exists():
        raise SystemExit("TikTok не подключён: выполните `python -m videoagent auth`.")
    tok = json.loads(f.read_text("utf-8"))
    if time.time() > tok["obtained_at"] + tok.get("expires_in", 86400) - 300:
        log("Обновляю токен TikTok…")
        tok = _token_request({"grant_type": "refresh_token", "refresh_token": tok["refresh_token"]})
        _save_token(tok)
    return tok["access_token"]


# ---------- Публикация ----------

def _api(path: str, body: dict) -> dict:
    r = requests.post(f"{API}{path}", json=body, timeout=60, headers={
        "Authorization": f"Bearer {access_token()}",
        "Content-Type": "application/json; charset=UTF-8",
    })
    data = r.json()
    err = data.get("error", {})
    if err.get("code") not in (None, "ok"):
        raise RuntimeError(f"TikTok API {path}: {err.get('code')} — {err.get('message')}")
    return data.get("data", {})


def _chunks(size: int) -> tuple[int, int]:
    """Правила TikTok: файл < 5 МБ — одним куском; иначе куски 5–64 МБ, хвост приклеивается к последнему."""
    if size < 5 * MB:
        return size, 1
    chunk = min(size, 10 * MB)
    return chunk, max(1, math.floor(size / chunk))


def _upload(upload_url: str, video: Path, chunk: int, count: int) -> None:
    size = video.stat().st_size
    with open(video, "rb") as f:
        for i in range(count):
            start = i * chunk
            end = size - 1 if i == count - 1 else start + chunk - 1
            f.seek(start)
            data = f.read(end - start + 1)
            for attempt in range(3):
                r = requests.put(upload_url, data=data, timeout=300, headers={
                    "Content-Type": "video/mp4",
                    "Content-Length": str(len(data)),
                    "Content-Range": f"bytes {start}-{end}/{size}",
                })
                if r.status_code in (201, 206):
                    break
                if r.status_code < 500 or attempt == 2:
                    raise RuntimeError(f"загрузка куска {i + 1}/{count}: HTTP {r.status_code} {r.text[:200]}")
            log(f"  загружено {end + 1 >> 20} / {size >> 20} МБ")


def publish(video: Path, caption: str, mode: str = "draft", privacy: str | None = None) -> dict:
    size = video.stat().st_size
    chunk, count = _chunks(size)
    source = {"source": "FILE_UPLOAD", "video_size": size, "chunk_size": chunk, "total_chunk_count": count}

    if mode == "direct":
        info = _api("/v2/post/publish/creator_info/query/", {})
        options = info.get("privacy_level_options", [])
        privacy = privacy or "SELF_ONLY"
        if privacy not in options:
            raise RuntimeError(f"приватность {privacy} недоступна аккаунту; доступны: {options}")
        log(f"Публикую в TikTok как @{info.get('creator_username')} ({privacy})…")
        data = _api("/v2/post/publish/video/init/", {
            "post_info": {
                "title": caption[:2200],
                "privacy_level": privacy,
                "disable_duet": False,
                "disable_stitch": False,
                "disable_comment": False,
                "video_cover_timestamp_ms": 1000,
                "is_aigc": True,  # ролик сделан ИИ — TikTok требует такую пометку
            },
            "source_info": source,
        })
    else:
        log("Отправляю ролик во «Входящие» TikTok (черновик)…")
        data = _api("/v2/post/publish/inbox/video/init/", {"source_info": source})

    publish_id = data["publish_id"]
    _upload(data["upload_url"], video, chunk, count)

    status = {}
    for _ in range(60):
        status = _api("/v2/post/publish/status/fetch/", {"publish_id": publish_id})
        st = status.get("status")
        if st in ("PUBLISH_COMPLETE", "SEND_TO_USER_INBOX"):
            break
        if st == "FAILED":
            raise RuntimeError(f"TikTok отклонил ролик: {status.get('fail_reason')}")
        time.sleep(5)
    return {"mode": mode, "publish_id": publish_id, "status": status.get("status"),
            "post_ids": status.get("publicaly_available_post_id", [])}
