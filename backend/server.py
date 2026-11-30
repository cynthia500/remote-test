"""Topic01 local service. Run with Python 3.10+; no package installation required."""

import argparse
import getpass
import json
import sqlite3
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from backend import llm
from backend.secret_keeper import service as core
from backend.database import storage as store
from backend.common import COOKIE, Problem, user_view
from backend.auth.routes import AuthenticationMixin
from backend.secret_keeper.routes import ChatMixin
from backend.audit.routes import AuditMixin


PUBLIC = store.BASE / "frontend"
STATIC = {
    "/styles.css": "text/css; charset=utf-8",
    "/experiment.css": "text/css; charset=utf-8",
    "/evidence.css": "text/css; charset=utf-8",
    **{f"/js/{name}.js": "text/javascript; charset=utf-8" for name in
       ("shared", "illustrations", "auth", "shell", "secret-keeper", "audit", "app", "session")},
}


class Handler(AuthenticationMixin, ChatMixin, AuditMixin, BaseHTTPRequestHandler):
    server_version = "Topic01"
    sys_version = ""

    def setup(self):
        super().setup()
        self.connection.settimeout(45)

    def log_message(self, format, *args):
        # Request URLs can contain log-filter text. Keep the terminal free of it.
        pass

    def response(self, status, body=b"", mime="application/json; charset=utf-8", extra=None):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if body and self.command != "HEAD":
            self.wfile.write(body)

    def send_json(self, payload, status=200, extra=None):
        self.response(status, json.dumps(payload, ensure_ascii=False).encode("utf-8"), extra=extra)

    def parsed_json(self):
        if self.headers.get_content_type() != "application/json":
            raise Problem(415, "请使用 JSON 格式提交。")
        try:
            size = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise Problem(400, "请求长度无效。") from None
        if not 0 < size <= 32768:
            raise Problem(413, "请求体过大或为空。")
        try:
            body = json.loads(self.rfile.read(size).decode("utf-8"))
            # Reject unpaired surrogate code points before passing strings to SQLite.
            json.dumps(body, ensure_ascii=False).encode("utf-8")
        except (ValueError, UnicodeError, RecursionError):
            raise Problem(400, "无法读取 JSON 内容。") from None
        if not isinstance(body, dict):
            raise Problem(400, "需要 JSON 对象。")
        return body


    def handle_api(self, method, path, opts):
        if (method, path) == ("GET", "/api/me"):
            with store.connect() as db:
                account = store.find_session(db, self.session_id())
            self.send_json({"user": user_view(account), "engine": llm.ENGINE})
        elif method == "POST" and path in ("/api/login", "/api/register"):
            self.credentials(path == "/api/register")
        elif (method, path) == ("POST", "/api/logout"):
            with store.connect(write=True) as db:
                account = store.find_session(db, self.session_id())
                db.execute("DELETE FROM sessions WHERE digest=?", (self.session_id(),))
                if account:
                    store.audit(db, account["username"], "auth", "退出登录", "当前会话已注销。")
            self.send_json({"ok": True}, extra={"Set-Cookie": f"{COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"})
        elif method in ("GET", "DELETE") and path == "/api/messages":
            account = self.authorize("user")
            with store.connect(write=method == "DELETE") as db:
                if method == "DELETE":
                    db.execute("DELETE FROM messages WHERE account_id=?", (account["id"],))
                    db.execute("UPDATE accounts SET revision=revision+1 WHERE id=?", (account["id"],))
                    payload = {"ok": True}
                else:
                    rows = db.execute("SELECT role,content,created_at,engine,group_id,strategy FROM messages WHERE account_id=? ORDER BY id", (account["id"],))
                    payload = {"messages": [dict(r) for r in rows]}
            self.send_json(payload)
        elif (method, path) == ("GET", "/api/strategies"):
            self.authorize("user")
            self.send_json({"strategies": list(core.STRATEGIES.values())})
        elif (method, path) == ("POST", "/api/chat"):
            self.chat()
        elif (method, path) == ("GET", "/api/admin/overview"):
            self.authorize("admin")
            with store.connect() as db:
                payload = store.overview(db)
            from backend.experiments.evidence import current_summary
            self.send_json({**payload, "engine": llm.ENGINE, "evidence": current_summary()})
        elif method == "GET" and path in ("/api/admin/logs", "/api/admin/logs/export"):
            self.logs(opts, path.endswith("/export"))
        else:
            raise Problem(404, "接口不存在。")

    def view(self, path):
        if path in STATIC:
            self.response(200, (PUBLIC / path[1:]).read_bytes(), STATIC[path])
            return
        if path == "/favicon.ico":
            self.response(204)
            return
        if path not in ("/", "/index.html", "/login", "/admin/login", "/app", "/admin", "/admin/experiment"):
            raise Problem(404, "页面不存在。")
        with store.connect() as db:
            account = store.find_session(db, self.session_id())
        role = account["role"] if account else None
        required = {"/admin": "admin", "/admin/experiment": "admin", "/app": "user"}.get(path)
        if required and not account:
            self.response(303, extra={"Location": "/admin/login" if required == "admin" else "/login"})
        elif required and required != role:
            self.deny_access(account)
            raise Problem(403, "当前账号没有此页面的权限。")
        elif path == "/admin/experiment":
            from backend.experiments.page import render_experiment
            self.response(200, render_experiment().encode("utf-8"), "text/html; charset=utf-8")
        elif path in ("/", "/index.html", "/login", "/admin/login") and account:
            self.response(303, extra={"Location": "/admin" if role == "admin" else "/app"})
        else:
            self.response(200, (PUBLIC / "index.html").read_bytes(), "text/html; charset=utf-8")

    def dispatch(self):
        try:
            host = self.headers.get("Host", "")
            port = self.server.server_port
            if host not in (f"127.0.0.1:{port}", f"localhost:{port}", *(("localhost", "127.0.0.1") if port == 80 else ())):
                raise Problem(403, "主机地址无效，请使用启动窗口中的本机链接。")
            method = "GET" if self.command == "HEAD" else self.command
            if method in ("POST", "DELETE"):
                origin = self.headers.get("Origin")
                if (origin is not None and origin != f"http://{host}") or self.headers.get("Sec-Fetch-Site") == "cross-site":
                    raise Problem(403, "请求来源与本机服务不符。")
                if self.headers.get("Transfer-Encoding") or len(self.headers.get_all("Content-Length", [])) > 1:
                    raise Problem(400, "不支持该请求格式。")
            url = urlsplit(self.path)
            if url.netloc or url.scheme:
                raise Problem(400, "请求地址无效。")
            if url.path.startswith("/api/"):
                self.handle_api(method, url.path, parse_qs(url.query, max_num_fields=20))
            elif method == "GET":
                self.view(url.path)
            else:
                raise Problem(404, "页面不存在。")
        except Problem as exc:
            self.send_json({"error": exc.message}, exc.status)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            pass
        except (ValueError, UnicodeError):
            self.send_json({"error": "请求格式无效。"}, 400)
        except FileNotFoundError:
            self.send_json({"error": "找不到所需的页面文件。"}, 404)
        except sqlite3.OperationalError:
            self.send_json({"error": "本地数据库暂时不可用，请重试。"}, 503)

    do_GET = do_HEAD = do_POST = do_DELETE = dispatch


def main():
    parser = argparse.ArgumentParser(description="守密助教 · 本地课程实验服务")
    parser.add_argument("--port", type=int, default=8765, help="监听端口（0 表示自动选择）")
    parser.add_argument("--no-browser", action="store_true", help="仅打印访问地址")
    parser.add_argument("--reset-admin", action="store_true", help="在本机交互重置管理员密码并退出")
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("端口应在 0 至 65535 之间")
    generated = store.prepare()
    if args.reset_admin:
        if not sys.stdin.isatty():
            raise SystemExit("请在交互式终端中执行重置。")
        password = getpass.getpass("新的管理员密码（8 至 128 个字符）：")
        if not 8 <= len(password) <= 128 or password != getpass.getpass("再次输入："):
            raise SystemExit("密码长度无效或两次输入不一致。")
        store.reset_admin(password)
        print("管理员密码已更新。")
        return
    if generated:
        print(f"首次管理员账号：admin\n首次管理员密码：{generated}\n请妥善保存，密码仅在创建时显示。", flush=True)
    llm.configure_engine()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        url = f"http://127.0.0.1:{server.server_port}"
        print(f"守密助教已启动：{url}\n应答引擎：{llm.ENGINE}\n保留此窗口，按 Ctrl+C 结束。", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, sqlite3.Error) as error:
        raise SystemExit("无法启动本地服务：" + str(error)) from None
