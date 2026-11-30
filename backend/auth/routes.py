import http.cookies
import re
import unicodedata
from backend import llm
from backend.common import COOKIE, Problem, user_view
from backend.database import storage as store
USER_NAME = re.compile(r"[a-zA-Z0-9_\-\u3400-\u9fff]{2,32}")


class AuthenticationMixin:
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
        self.send_json({"user": user_view(account), "engine": llm.ENGINE}, extra={"Set-Cookie": cookie})
