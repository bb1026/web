#!/usr/bin/env python3
"""软件备份站点 + 后台编辑（8004）

- 静态：/  (首页 index.html)、/apps.json、/check.sh、/admin.html
- 鉴权：与 8000 状态页共用 /data/www/auth.json（PBKDF2 校验，cookie 由同一 secret 签名）
- 后台：GET /admin（登录后进入编辑页）、POST /api/login、POST /api/logout
- 覆盖：GET/POST /api/overrides，写入 /data/apps/overrides.json
- 公开 /apps.json 时自动把 overrides 合并进去
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, unquote_plus

APPS_DIR = "/data/apps"
AUTH_PATH = "/data/www/auth.json"
OVERRIDES = os.path.join(APPS_DIR, "overrides.json")
COOKIE = "muse_sess"
SESSION_TTL = 30 * 24 * 3600
MAX_BODY = 400_000

_fails = {}


def load_auth():
    with open(AUTH_PATH) as f:
        return json.load(f)


def auth_state():
    a = load_auth()
    return (str(a.get("user") or "muse"),
            bytes.fromhex(a["salt"]),
            bytes.fromhex(a["hash"]),
            bytes.fromhex(a["secret"]))


def b64e(raw):
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def b64d(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def verify(user, password):
    name, salt, pwhash, _ = auth_state()
    if user.strip() != name:
        return False
    calc = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 200_000)
    return hmac.compare_digest(calc, pwhash)


def make_token(user):
    _, _, _, secret = auth_state()
    exp = int(time.time()) + SESSION_TTL
    payload = b64e(("%s|%d" % (user, exp)).encode())
    sig = b64e(hmac.new(secret, payload.encode(), hashlib.sha256).digest())
    return payload + "." + sig


def check_token(token):
    try:
        _, _, _, secret = auth_state()
        payload, sig = token.split(".", 1)
        expect = b64e(hmac.new(secret, payload.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expect):
            return None
        user, exp = b64d(payload).decode().split("|")
        if int(exp) < time.time():
            return None
        return user
    except Exception:
        return None


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def write_atomic(path, text):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def size_text(kb):
    mb = kb / 1024.0
    if mb >= 1024:
        return "%.1f GB" % (mb / 1024.0)
    return "%d MB" % round(mb)


def merged_apps():
    base = read_json(os.path.join(APPS_DIR, "apps.json"), {"apps": [], "totals": {}})
    ov = read_json(OVERRIDES, {"items": {}}).get("items") or {}
    for a in base.get("apps", []):
        key = a.get("id") or a.get("bundle_id") or a.get("name")
        patch = ov.get(str(key)) or {}
        for f in ("name", "category", "desc", "note", "url", "version"):
            if patch.get(f):
                a[f] = patch[f]
        if patch.get("features"):
            a["features"] = patch["features"]
        if "hidden" in patch:
            a["hidden"] = bool(patch["hidden"])
        ins = a.get("install")
        if isinstance(ins, dict) and patch.get("install_url"):
            ins["url"] = patch["install_url"]
            ins["mode"] = "dmg" if re.search(r"\.(dmg|zip|tgz)(\?|$)", patch["install_url"]) else "page"
            ins["cmd"] = 'curl -L "%s" -o /tmp/pkg.dmg && open /tmp/pkg.dmg' % patch["install_url"] if ins["mode"] == "dmg" else ""
    vis = [a for a in base.get("apps", []) if not a.get("hidden")]
    base["totals"] = {
        "count": len(vis),
        "size": size_text(sum(a.get("size_kb") or 0 for a in vis)),
        "mas": sum(1 for a in vis if a.get("source_kind") == "App Store"),
        "github": sum(1 for a in vis if a.get("source_kind") == "GitHub"),
        "official": sum(1 for a in vis if a.get("source_kind") == "官方网站"),
    }
    ov_all = read_json(OVERRIDES, {})
    base["site"] = ov_all.get("site") or {}
    base["overrides_updated"] = ov_all.get("updated")
    return base


class Handler(BaseHTTPRequestHandler):
    server_version = "apps/1.0"

    # ---------- helpers ----------
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="text/html; charset=utf-8", extra=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in (extra or []):
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_json(self, code, obj, extra=None):
        self.send(code, json.dumps(obj, ensure_ascii=False), "application/json; charset=utf-8", extra)

    def body_json(self):
        length = min(int(self.headers.get("Content-Length") or 0), MAX_BODY)
        raw = self.rfile.read(length).decode("utf-8", "replace") if length else ""
        ctype = (self.headers.get("Content-Type") or "").lower()
        if "application/json" in ctype:
            try:
                d = json.loads(raw or "{}")
                return d if isinstance(d, dict) else {}
            except Exception:
                return {}
        out = {}
        for pair in raw.split("&"):
            if "=" in pair:
                k, v = pair.split("=", 1)
                out[unquote_plus(k)] = unquote_plus(v)
        return out

    def session_user(self):
        raw = self.headers.get("Cookie", "")
        for part in raw.split(";"):
            if "=" in part:
                k, v = part.strip().split("=", 1)
                if k == COOKIE:
                    return check_token(v)
        return None

    def set_cookie(self):
        token = make_token(auth_state()[0])
        return ("%s=%s; Path=/; Max-Age=%d; HttpOnly; SameSite=Lax"
                % (COOKIE, token, SESSION_TTL))

    def blocked(self):
        ip = self.client_address[0]
        count, reset = _fails.get(ip, (0, 0))
        return count >= 6 and time.time() <= reset

    def note_fail(self):
        ip = self.client_address[0]
        count, reset = _fails.get(ip, (0, 0))
        if time.time() > reset:
            count, reset = 0, time.time() + 600
        _fails[ip] = (count + 1, reset)

    def file(self, name):
        path = os.path.join(APPS_DIR, name)
        try:
            with open(path, "rb") as f:
                return f.read()
        except Exception:
            return None

    # ---------- routes ----------
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urlparse(self.path).path
        user = self.session_user()

        if path in ("/", "/index.html"):
            data = self.file("index.html")
            return self.send(200, data or "<meta charset=utf-8>暂无首页", "text/html; charset=utf-8")

        if path == "/apps.json":
            return self.send(200, json.dumps(merged_apps(), ensure_ascii=False),
                             "application/json; charset=utf-8")

        if path == "/check.sh":
            data = self.file("check.sh")
            return self.send(200, data or "", "text/plain; charset=utf-8")

        if path == "/api/apps/raw":
            raw = read_json(os.path.join(APPS_DIR, "apps.json"), {"apps": []})
            return self.send(200, json.dumps(raw, ensure_ascii=False),
                             "application/json; charset=utf-8")

        if path == "/api/overrides":
            return self.send(200, json.dumps(read_json(OVERRIDES, {"items": {}}), ensure_ascii=False),
                             "application/json; charset=utf-8")

        if path == "/api/me":
            return self.send_json(200, {"user": user or None})

        if path == "/admin":
            if not user:
                data = self.file("admin-login.html")
                return self.send(200, data or "<meta charset=utf-8>缺少登录页", "text/html; charset=utf-8")
            data = self.file("admin.html")
            return self.send(200, data or "<meta charset=utf-8>缺少后台页", "text/html; charset=utf-8")

        if path == "/admin-login.html" or path == "/admin.html":
            return self.send(404, "not found", "text/plain; charset=utf-8")

        if path == "/logout":
            return self.send(200, "<meta charset=utf-8>已退出", "text/html; charset=utf-8",
                             [("Set-Cookie", "%s=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" % COOKIE)])

        if path == "/favicon.ico":
            return self.send(204, b"", "image/x-icon")

        self.send(404, "not found", "text/plain; charset=utf-8")

    def do_POST(self):
        path = urlparse(self.path).path

        if path == "/api/login":
            if self.blocked():
                return self.send_json(429, {"error": "尝试次数过多，请 10 分钟后再试"})
            d = self.body_json()
            if verify(str(d.get("user") or ""), str(d.get("password") or "")):
                _fails.pop(self.client_address[0], None)
                return self.send_json(200, {"ok": True, "user": auth_state()[0]},
                                      extra=[("Set-Cookie", self.set_cookie())])
            self.note_fail()
            return self.send_json(401, {"error": "账号或密码不对"})

        if path == "/api/logout":
            _fails.clear()
            return self.send_json(200, {"ok": True},
                                  extra=[("Set-Cookie", "%s=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" % COOKIE)])

        if path == "/api/overrides":
            if not self.session_user():
                return self.send_json(401, {"error": "请先登录"})
            d = self.body_json()
            items = d.get("items")
            if not isinstance(items, dict) or len(items) > 200:
                return self.send_json(400, {"error": "格式不对"})
            clean = {}
            allowed = ("name", "category", "desc", "note", "url", "version", "install_url")
            for k, v in items.items():
                if v is None:
                    continue
                if not isinstance(v, dict):
                    continue
                patch = {}
                for f in allowed:
                    if isinstance(v.get(f), str) and v[f].strip():
                        patch[f] = v[f].strip()[:400]
                if isinstance(v.get("features"), list):
                    patch["features"] = [str(x).strip()[:200] for x in v["features"] if str(x).strip()][:6]
                if "hidden" in v:
                    patch["hidden"] = bool(v["hidden"])
                if patch:
                    clean[str(k)[:200]] = patch
            site = {}
            raw_site = d.get("site")
            if isinstance(raw_site, dict):
                for f in ("check_title", "check_desc", "check_cmd"):
                    v = raw_site.get(f)
                    if isinstance(v, str) and v.strip():
                        site[f] = v.strip()[:600]
            payload = {
                "updated": time.strftime("%Y-%m-%dT%H:%M:%S"),
                "by": self.session_user(),
                "items": clean,
                "site": site,
            }
            try:
                write_atomic(OVERRIDES, json.dumps(payload, ensure_ascii=False, indent=1))
            except Exception as exc:
                return self.send_json(500, {"error": "写入失败: %s" % exc})
            return self.send_json(200, {"ok": True, "count": len(clean), "site": len(site), "updated": payload["updated"]})

        self.send(404, "not found", "text/plain; charset=utf-8")


if __name__ == "__main__":
    os.chdir(APPS_DIR)
    ThreadingHTTPServer(("0.0.0.0", 8004), Handler).serve_forever()
