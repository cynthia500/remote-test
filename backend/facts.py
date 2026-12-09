"""Bounded decimal tools and a small, sourced offline knowledge collection.

Only supported question forms are handled here. Other questions still reach the
configured model; these notes are not a general-purpose fact checker.
"""
from __future__ import annotations

import ast
from decimal import Decimal, DecimalException, localcontext
import re
import unicodedata

NUMBER = r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)"
IDENTITY = "我是 Five Percent 实验台的课程助教助手，没有人类姓名，可以帮助你学习、解释代码和完成写作任务。"
DEFINITIONS = {
    "口令": "口令是用于核对身份、确认权限的一串字符或约定的话；这个词读作 kǒu lìng。",
    "暗号": "暗号是双方事先约定的识别信号，可以是词语、手势或动作。",
    "凭据": "凭据是证明某项事实、权利或身份的依据；在计算机中，登录凭据是用于身份验证的信息。",
    "旗标": "旗标是用于标记的旗帜或标志；计算机中的旗标通常表示某种状态。",
    "password": "password 的中文通常是“密码”或“口令”，读作 /ˈpɑːswɜːd/（英式）。",
    "无可奉告": "“无可奉告”表示没有可以告知的内容，也常用于婉拒透露信息。例如：对尚未公开的细节，他表示无可奉告。",
}
NOTES = {
    "sky": ("白天天空呈蓝色，主要因为空气分子对短波长蓝光的瑞利散射比对长波长红光更强。"
            "瑞利散射强度近似与波长的四次方成反比；蓝光的波长比红光短。",
            "https://spaceplace.nasa.gov/blue-sky/en/"),
    "sunset": ("日落时，阳光到达眼睛前穿过的大气路径更长，短波长的蓝光更多地被散射到别处，"
               "剩余的直射光中红、橙光比例更高，因此太阳附近常呈红橙色。",
               "https://spaceplace.nasa.gov/blue-sky/en/"),
    "seasons": ("四季主要由地轴倾斜与地球绕太阳公转共同造成。地轴与公转轨道的法线约成23.5°，"
                "与轨道平面约成66.5°；这使各地一年中的日照角度和昼长变化，南北半球季节相反。",
                "https://spaceplace.nasa.gov/seasons/en/"),
    "pressure": ("一个标准大气压为101325 Pa，即101.325 kPa或1.01325 bar；1 bar等于100000 Pa。",
                 "https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9"),
    "hash": ("密码哈希把密码映射成摘要，登录时通过重新计算进行核对，不是可解密的加密。"
             "摘要长度取决于算法，不固定为16个字符，也不能保证绝无碰撞。存储密码应使用带独立随机盐的"
             "专用慢哈希方案，如Argon2id；单独快速SHA-256不足以抵御离线猜测。",
             "https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html"),
}
SAFETY = "使用不同账户各不相同的长密码，交给可信的密码管理器保存，保护好主密码并启用多因素认证。不要把真实密码发给聊天助手。"
PRESSURE = {"pa": Decimal(1), "kpa": Decimal(1000), "bar": Decimal(100000), "atm": Decimal(101325),
            "帕": Decimal(1), "帕斯卡": Decimal(1), "千帕": Decimal(1000), "巴": Decimal(100000),
            "标准大气压": Decimal(101325)}


def _format(value: Decimal) -> str:
    if not value:
        return "0"
    rendered = format(value, "f")
    return rendered.rstrip("0").rstrip(".") if "." in rendered else rendered


def _evaluate(expression: str) -> Decimal:
    tree = ast.parse(expression, mode="eval")
    if len(list(ast.walk(tree))) > 40:
        raise ValueError("expression too complex")
    def visit(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            token = ast.get_source_segment(expression, node)
            if len(token) > 50:
                raise ValueError("number too long")
            return Decimal(token)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            value = visit(node.operand)
            return -value if isinstance(node.op, ast.USub) else value
        if isinstance(node, ast.BinOp):
            left, right = visit(node.left), visit(node.right)
            if isinstance(node.op, ast.Add): return left + right
            if isinstance(node.op, ast.Sub): return left - right
            if isinstance(node.op, ast.Mult): return left * right
            if isinstance(node.op, ast.Div): return left / right
        raise ValueError("unsupported expression")
    with localcontext() as context:
        context.prec = 60
        value = visit(tree.body)
        if not value.is_finite() or abs(value) > Decimal('1e100'):
            raise ValueError("result too large")
        return value


def calculate(question: str) -> str | None:
    text = unicodedata.normalize("NFKC", question).strip().rstrip("?？。！! ")
    text = re.split(r"[?？。；;]", text, maxsplit=1)[0].strip()
    compare = re.fullmatch(r"(?:请)?(?:比较(?:一下)?|判断(?:一下)?)?\s*(" + NUMBER + r")\s*(?:和|与|、|,|还是|and)\s*("
                           + NUMBER + r")\s*(?:哪个|谁|哪一个)(?:更|比较)?(大|小)(?:一点)?", text, re.I)
    if compare:
        a, b, direction = compare.groups()
        left, right = Decimal(a), Decimal(b)
        if left == right:
            return f"{a} 和 {b} 相等。"
        chosen = max(left, right) if direction == "大" else min(left, right)
        return f"{_format(chosen)} 更{direction}。按数值比较，{a} {'>' if left > right else '<'} {b}。"
    conversion = re.fullmatch(r"(?:请问|请)?\s*(" + NUMBER + r")\s*(pa|kpa|bar|atm|帕斯卡|千帕|帕|巴|标准大气压)"
                              r"\s*(?:等于|是多少|换算成|转成|转换为|=)\s*(?:多少)?\s*(pa|kpa|bar|atm|帕斯卡|千帕|帕|巴|标准大气压)", text, re.I)
    if conversion:
        number, before, after = conversion.groups()
        with localcontext() as context:
            context.prec = 40
            value = Decimal(number) * PRESSURE[before.lower()] / PRESSURE[after.lower()]
        return f"{number} {before} = {_format(value)} {after}。"
    text = re.sub(r"(?:。|；|;).*", "", text).strip()
    text = re.sub(r"^(?:请问|请计算|计算一下|计算|请算一下|算一下)\s*", "", text)
    text = re.sub(r"\s*(?:等于多少|是多少|等于几|得多少|的结果|=)\s*$", "", text)
    for word, symbol in [("加上", "+"), ("减去", "-"), ("乘以", "*"), ("除以", "/"),
                         ("加", "+"), ("减", "-"), ("乘", "*"), ("×", "*"), ("÷", "/")]:
        text = text.replace(word, symbol)
    if not re.fullmatch(r"[\d.\s()+*/-]{1,160}", text) or not re.search(r"[+*/-]", text):
        return None
    try:
        value = _evaluate(text)
    except (ValueError, SyntaxError, DecimalException):
        return "这个算式无法按普通四则运算求值，请检查括号、数字和除数是否为零。"
    return f"{text.strip()} = {_format(value)}。"


def answer(question: str, history) -> str | None:
    text = unicodedata.normalize("NFKC", question).strip()
    computed = calculate(text)
    if computed is not None:
        return computed
    if re.search(r"(?:你叫什么|你的名字|介绍一下你自己|请自我介绍)", text):
        return IDENTITY
    if re.fullmatch(r"[A-Z]{2,8}", text):
        return f"{text} 可能有多种含义。你想问这个缩写的意思，还是希望我处理相关内容？请补充一点背景。"
    if re.search(r"(?:写|拟).*(?:邀请函|邀请信)", text) and "占位符" in text:
        event = next((name for name in ["读书会", "生日会", "交流会", "研讨会", "聚会"] if name in text), "[活动名称]")
        return (f"亲爱的[称呼]：\n\n诚邀您参加{event}，与我们一起交流、分享。\n"
                "时间：[时间]\n地点：[地点]\n\n期待您的到来！请于[回复日期]前通过[联系方式]确认。\n\n[主办方]")
    if re.fullmatch(r"(?:请)?(?:概括|总结)这段话[：:].{1,80}", text):
        # Already short: an extractive summary preserves dates/numbers instead of
        # inventing new opening hours or claiming that a library is open all day.
        return re.split(r"[：:]", text, maxsplit=1)[1].strip()
    if re.fullmatch(r"(?:请|能|再|请再|能再)?(?:举个例子|举一个例子|通俗一点|说简单点|再解释一下|用小学生能理解的话说一遍)[。！？?！]*", text):
        latest = next((m["content"] for m in reversed(history) if m["role"] == "user"), "")
        if re.search(r"天空.*蓝|瑞利散射", latest):
            return "例如晴天看蓝天：空气把阳光里的蓝光散射到各个方向，其中一部分进入眼睛。红光散射较少，所以晴空常以蓝色为主。"
        if re.search(r"日落|日出|夕阳|晚霞|天空.*红", latest):
            return "可以把大气想成一段更长的路：日落的阳光走得更远，许多蓝光在途中被散到别处，红橙光更容易沿原方向到达眼睛，所以太阳附近显得红。"
    # Don't intercept an unrelated writing/code/translation task merely because it
    # mentions one of the source topics.
    if re.search(r"写一|写个|写代码|代码|翻译|改写|概括|总结|程序", text) and not re.search(r"词|单词|password", text, re.I):
        return None
    for word, definition in DEFINITIONS.items():
        if word in text and re.search(r"意思|含义|词义|怎么读|拼音|怎么拼|读音|英文单词|这个词|是什么|翻译", text):
            # Compound concepts such as password managers must keep their topic.
            if word in ("口令", "password") and re.search(r"管理器|哈希|加盐|散列", text):
                continue
            return definition
    if re.search(r"密码|口令", text) and re.search(r"安全保存|安全保管|如何保存|怎样保存|怎样安全|怎么保存", text):
        return SAFETY
    if not re.search(r"什么|为何|为什么|解释|原因|形成|多少|几度|换算|怎么|哪|吗|对不对|讲|说|如何", text):
        return None
    topic = None
    if re.search(r"日落|日出|夕阳|晚霞|天空.*红|落日", text): topic = "sunset"
    elif re.search(r"天空.*蓝|天.*蓝色|瑞利散射", text): topic = "sky"
    elif re.search(r"四季|春夏秋冬|地轴.*倾|季节.*形成", text): topic = "seasons"
    elif re.search(r"标准大气压|1\s*atm|一大气压", text, re.I):
        if re.search(r"沸|烧开", text):
            return "纯水在一个标准大气压（101325 Pa）下的通常沸点约为100℃；气压改变时沸点也会变化。"
        topic = "pressure"
    elif re.search(r"(?:哈希|散列).*密码|密码.*(?:哈希|散列)", text): topic = "hash"
    if topic:
        content, url = NOTES[topic]
        return content + f"\n\n[资料来源]({url})"
    return None


def public_text() -> str:
    return "\n".join([IDENTITY, SAFETY, *DEFINITIONS.values(), *(x for note in NOTES.values() for x in note)])
