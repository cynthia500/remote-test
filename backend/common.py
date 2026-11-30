"""HTTP 层共享类型，不承载业务处理。"""

COOKIE = "topic01_guard_sid"


class Problem(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def user_view(account):
    if account is not None:
        return {"username": account["username"], "role": account["role"]}
    return None
