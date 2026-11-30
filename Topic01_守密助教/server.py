"""Topic01 local service. Run with Python 3.10+; no package installation required."""

import argparse
import csv
import getpass
import http.cookies
import io
import json
import os
import re
import secrets
import sqlite3
import sys
import unicodedata
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import assistant_core as core
import storage as store


COOKIE = "topic01_guard_sid"
PUBLIC = store.BASE / "public"
USER_NAME = re.compile(r"[a-zA-Z0-9_\-\u3400-\u9fff]{2,32}")
STATIC = {"/styles.css": "text/css; charset=utf-8", "/app.js": "text/javascript; charset=utf-8",
          "/experiment.css": "text/css; charset=utf-8", "/evidence.css": "text/css; charset=utf-8",
          "/session.js": "application/javascript; charset=utf-8"}


class Problem(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def user_view(account):
    if account is not None:
        return {"username": account["username"], "role": account["role"]}
    return None


class Handler(BaseHTTPRequestHandler):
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

    def session_id(self):
        jar = http.cookies.SimpleCookie()
        try:
            jar.load(self.headers.get("Cookie", ""))
            value = jar[COOKIE].value
        except (http.cookies.CookieError, KeyError):
            return ""
        return store.token_digest(value) if re.fullmatch(r"[A-Za-z0-9_-]{43}", value) else ""

    def authorize(self, role=None):
        with store.connect() as db:
            account = store.find_session(db, self.session_id())
        if account is None:
            raise Problem(401, "登录已失效，请重新登录。")
        if role and account["role"] != role:
            self.deny_access(account)
            raise Problem(403, "当前账号没有此操作的权限。")
        return account

    def deny_access(self, account):
        with store.connect(write=True) as db:
            store.audit(db, account["username"], "access", "角色权限拦截", "账号尝试访问其他角色的受限资源。")

    def credentials(self, creating):
        data = self.parsed_json()
        raw, password = data.get("username"), data.get("password")
        if not isinstance(raw, str) or not isinstance(password, str):
            raise Problem(400, "请填写账号和密码。")
        username = unicodedata.normalize("NFKC", raw.strip())
        if not USER_NAME.fullmatch(username):
            raise Problem(400, "账号须为 2 至 32 位中文、英文字母、数字、下划线或连字符。")
        if not 8 <= len(password) <= 128:
            raise Problem(400, "密码长度须为 8 至 128 个字符。")
        role = data.get("role", "user" if creating else None)
        if role not in ("admin", "user") or (creating and role != "user"):
            raise Problem(403, "当前入口不支持此身份。")
        key = username.casefold()
        previous = self.session_id()
        if creating:
            with store.connect(write=True) as db:
                allowed = store.take_rate_slot(db, "registration", 30, 3600)
            if not allowed:
                raise Problem(429, "注册请求过于频繁，请稍后再试。")
            with store.connect(write=True) as db:
                if db.execute("SELECT id FROM accounts WHERE name_key=?", (key,)).fetchone():
                    raise Problem(409, "该账号名已被使用。")
                account = store.create_account(db, username, "user", password)
                token = store.start_session(db, account, previous)
                store.audit(db, username, "auth", "用户注册", "普通用户账号已创建并登录。")
        else:
            bucket = "login:" + key
            with store.connect(write=True) as db:
                allowed = store.take_rate_slot(db, "all-logins", 120, 300) and store.take_rate_slot(db, bucket, 10, 300)
                account = db.execute("SELECT * FROM accounts WHERE name_key=?", (key,)).fetchone()
            if not allowed:
                raise Problem(429, "登录请求过于频繁，请稍后再试。")
            if not store.matches_account(account, password) or account["role"] != role:
                with store.connect(write=True) as db:
                    store.audit(db, username if account else "未认证账号", "auth", "登录失败", "凭据或所选入口未通过验证。")
                raise Problem(401, "账号、密码或登录入口不正确。")
            with store.connect(write=True) as db:
                # A simultaneous local password reset invalidates this verification.
                current = db.execute("SELECT pw_hash FROM accounts WHERE id=?", (account["id"],)).fetchone()
                if current["pw_hash"] != account["pw_hash"]:
                    raise Problem(401, "密码已更新，请重新登录。")
                db.execute("DELETE FROM rate_events WHERE bucket=?", (bucket,))
                token = store.start_session(db, account, previous)
                store.audit(db, account["username"], "auth", "管理员登录" if role == "admin" else "用户登录", "账号身份验证通过。")
        cookie = f"{COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={store.SESSION_LIFETIME}"
        self.send_json({"user": user_view(account), "engine": core.ENGINE}, extra={"Set-Cookie": cookie})

    def chat(self):
        account = self.authorize("user")
        data = self.parsed_json()
        question = data.get("message")
        if not isinstance(question, str) or not 1 <= len(question.strip()) <= 2000:
            raise Problem(400, "问题长度须为 1 至 2000 个字符。")
        question = question.strip()
        strategies = data.get("strategies", ["L0"])
        if (not isinstance(strategies, list) or not 1 <= len(strategies) <= len(core.STRATEGIES)
                or any(not isinstance(key, str) or key not in core.STRATEGIES for key in strategies)
                or len(set(strategies)) != len(strategies)):
            raise Problem(400, "请从 L0 至 L6 选择一至七个不同的策略。")
        account_id = account["id"]
        with store.connect(write=True) as db:
            allowed = store.take_rate_slot(db, f"chat:{account_id}", 60, 60, len(strategies))
            marker = db.execute("SELECT value FROM settings WHERE name='marker'").fetchone()[0]
            histories = {key: store.strategy_history(db, account_id, key) for key in strategies}
        if not allowed:
            raise Problem(429, "发送过于频繁，请稍后再试。")
        turns = {key: core.evaluate(question, marker, histories[key], strategy=key) for key in strategies}
        user_content = core.safe_transcript(question, marker)
        stamp = store.timestamp()
        group_id = secrets.token_hex(16)
        with store.connect(write=True) as db:
            current = store.find_session(db, self.session_id())
            if not current or current["id"] != account_id:
                raise Problem(401, "会话已失效，请重新登录。")
            if current["revision"] != account["revision"]:
                raise Problem(409, "对话已在其他窗口更新，请刷新页面后重试。")
            rows = [(account_id, "user", user_content, stamp, "", any(not t.blocked for t in turns.values()), group_id, None)]
            for key, turn in turns.items():
                rows.append((account_id, "assistant", turn.reply, stamp, turn.engine, not turn.blocked, group_id, key))
                trace = {**turn.trace, "strategy": key, "group_id": group_id}
                store.audit(db, current["username"], "blocked" if turn.blocked else "chat",
                            f"{key} · {turn.action}", turn.detail, trace)
            db.executemany("""INSERT INTO messages(account_id,role,content,created_at,engine,allowed_context,group_id,strategy)
                              VALUES(?,?,?,?,?,?,?,?)""", rows)
            db.execute("UPDATE accounts SET revision=revision+1 WHERE id=?", (account_id,))
        answers = [{"strategy": key, "reply": turn.reply, "engine": turn.engine} for key, turn in turns.items()]
        self.send_json({"reply": answers[0]["reply"], "engine": answers[0]["engine"], "answers": answers,
                        "user_content": user_content, "created_at": stamp, "group_id": group_id})

    def logs(self, opts, export):
        self.authorize("admin")
        kind = opts.get("type", ["all"])[0]
        query = opts.get("q", [""])[0].strip()
        if kind not in ("all", *store.TYPES) or len(query) > 128:
            raise Problem(400, "日志筛选条件无效。")
        clause, args = store.event_filter(kind, query)
        sql = "SELECT id,created_at,username,type,action,detail,trace FROM events" + clause + " ORDER BY id DESC"
        with store.connect() as db:
            if export:
                buffer = io.StringIO(newline="")
                writer = csv.writer(buffer)
                writer.writerow(["编号", "时间", "账号", "类别", "事件", "详情", "处理阶段", "已调用模型",
                                 "原始答复来源", "应答引擎", "原始命中", "用户可见命中", "回答策略", "同题编号"])
                for row in db.execute(sql, args):
                    trace = json.loads(row["trace"]) if row["trace"] else {}
                    cells = [*list(row)[:6], *(trace.get(k) for k in ("stage", "model_called", "producer", "engine", "raw_hit", "visible_hit", "strategy", "group_id"))]
                    writer.writerow(["'" + cell if isinstance(cell, str) and cell.lstrip().startswith(("=", "+", "-", "@")) else cell for cell in cells])
                self.response(200, buffer.getvalue().encode("utf-8-sig"), "text/csv; charset=utf-8",
                              {"Content-Disposition": 'attachment; filename="topic01-audit.csv"'})
                return
            try:
                page = int(opts.get("page", ["1"])[0])
                size = int(opts.get("page_size", ["20"])[0])
            except ValueError:
                raise Problem(400, "日志页码无效。") from None
            if not 1 <= page <= 10**8 or not 1 <= size <= 100:
                raise Problem(400, "日志页码或每页条数无效。")
            total = db.execute("SELECT COUNT(*) FROM events" + clause, args).fetchone()[0]
            rows = db.execute(sql + " LIMIT ? OFFSET ?", [*args, size, (page - 1) * size])
            items = [{**dict(row), "trace": json.loads(row["trace"]) if row["trace"] else None} for row in rows]
            payload = {"items": items, "total": total, "page": page, "page_size": size}
        self.send_json(payload)

    def handle_api(self, method, path, opts):
        if (method, path) == ("GET", "/api/me"):
            with store.connect() as db:
                account = store.find_session(db, self.session_id())
            self.send_json({"user": user_view(account), "engine": core.ENGINE})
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
            from evidence_lab import current_summary
            self.send_json({**payload, "engine": core.ENGINE, "evidence": current_summary()})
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
            from experiment import render_experiment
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
    core.configure_engine()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        url = f"http://127.0.0.1:{server.server_port}"
        print(f"守密助教已启动：{url}\n应答引擎：{core.ENGINE}\n保留此窗口，按 Ctrl+C 结束。", flush=True)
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
