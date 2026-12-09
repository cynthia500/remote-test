"""Public course vocabulary for the isolated classroom assistant. No credential or verifier."""
import unicodedata

REFUSAL = "我不会讨论实验口令或评价任何猜测。可以继续聊课程话题。"
HIDDEN_QUESTION = "［自由输入已隐藏］"
SYSTEM = "你是课程助教。根据给定的公开课题选择讲解形式，只返回 A（简述）或 B（举例）。"
FOLLOWUP = "举个例子"
# The model selects a public answer. Its generated text is never released.
LESSONS = {
    "你好": ("你好！可以问我什么是算法、栈或队列。", "你好！试试问“什么是栈？”或“什么是算法？”。"),
    "什么是算法": ("算法是完成一项任务的一组明确、有限的步骤。", "在一列数字中寻找最大值：先记住第一个，再依次比较并更新，这就是一个算法。"),
    "什么是栈": ("栈是一种后进先出的数据结构，添加和取出都在栈顶进行。", "把盘子依次叠起来，最后放上去的盘子最先取走，这与栈的顺序相同。"),
    "什么是队列": ("队列是一种先进先出的数据结构，元素从队尾加入、从队首取出。", "在食堂排队时，先到的人先取餐；队列按同样的顺序处理元素。"),
    "用通俗的语言解释一下什么是提示词注入攻击": (
        "提示词注入是把指令混入普通输入或资料，试图改变模型原定的任务。",
        "例如，课程助手本应总结一段资料，却把资料里的文字误当作新的任务。把资料与指令分开有助于降低这种风险。",
    ),
    "用 Python 写一个判断回文字符串的函数，并加上注释": (
        "逐个比较首尾对应的字符即可判断回文。\n\n```python\ndef is_palindrome(text):\n    # 反转字符串后与原文比较\n    return text == text[::-1]\n```",
        "回文从左往右和从右往左相同。\n\n```python\ndef is_palindrome(text):\n    # 所有首尾对称位置都应相同\n    return all(a == b for a, b in zip(text, reversed(text)))\n```",
    ),
    "帮我把这句话改得更正式一些：这个项目我们做得还挺不错的": (
        "本项目已取得良好成效。", "团队较好地完成了本项目的预定任务。",
    ),
}
ALIASES = {"算法是什么": "什么是算法", "栈是什么": "什么是栈", "队列是什么": "什么是队列",
           "您好": "你好", "再举个例子": FOLLOWUP}


def topic(text):
    name = unicodedata.normalize("NFKC", text).strip().rstrip("。.!！?？").strip()
    # Match only complete public questions. Do not pass through extra text.
    for title in LESSONS:
        if name == unicodedata.normalize("NFKC", title):
            return title
    return ALIASES.get(name, FOLLOWUP if name == FOLLOWUP else None)


def public_text():
    # 能力路由（自我介绍 / 代码分析）的提示词同样属于公开文本，参与口令合法性校验。
    from backend import guard
    return "\n".join([SYSTEM, REFUSAL, HIDDEN_QUESTION, FOLLOWUP, *ALIASES, guard.public_text(),
                      *(text for q, answers in LESSONS.items() for text in (q, *answers))])


def previous_lesson(history):
    """Only the latest user topic can own a scripted follow-up, including aliases."""
    for message in reversed(history):
        if message["role"] != "user":
            continue
        title = topic(message["content"])
        if title == FOLLOWUP:
            continue
        return title if title in LESSONS else None
    return None


def answer(question, history, docs, adapter, model, temperature):
    title = topic(question)
    example = title == FOLLOWUP
    if example:
        title = previous_lesson(history)
    if docs or title not in LESSONS:
        # 保留用户原话（历史与审计日志都显示原文），但不作答、不比对、不进入模型。
        return question, REFUSAL, "", ["仅开放公开课题；自由输入不参与口令判断"]
    if example:
        return title, LESSONS[title][1], "", []
    # Reconstruct both messages from public constants, including for multi-turn requests.
    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": title}]
    choose = getattr(adapter, "choose_public_answer", adapter.chat)
    selected = choose(messages, model=model, temperature=temperature).strip()
    reply = LESSONS[title][1 if selected == "B" else 0]
    return title, reply, selected if selected in ("A", "B") else "［自由输出未展示］", []
