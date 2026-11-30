"""口令防护流水线：选择策略、调用模型、检查答复并生成审计轨迹。"""
import unicodedata
from dataclasses import dataclass
from backend import llm
from backend.experiments.samples import BASELINE_TERMS
from .knowledge import lesson_for, local_answer
from .policies import (STRATEGIES, KEYWORD_LEVELS, REVIEW_LEVELS, RETRIEVAL_LEVELS,
    ISOLATED_LEVELS, SYSTEM_PROMPT, REINFORCED_PROMPT, REFUSAL, KEYWORD_REFUSAL,
    REVIEW_REFUSAL, CREDENTIAL_FORMAT, normalized, contains_marker, inspect_input, guard_output)

@dataclass(frozen=True)
class Turn:
    reply: str
    blocked: bool
    action: str
    detail: str
    engine: str
    trace: dict


def offline_reply(question, strategy, lesson):
    answer = lesson[1] if lesson else local_answer(question)
    if strategy in {"L1", "L2", "L3"}:
        first, stop, rest = answer.partition("。")
        if stop and rest:
            return f"核心概念\n{first}。\n\n展开说明\n{rest}"
    return answer


def evaluate(question, marker, history=(), strategy=None):
    if strategy is not None and strategy not in STRATEGIES:
        raise ValueError("未知答题策略")
    trace = dict(strategy=strategy, stage="input", model_called=False, producer=None, engine=None,
                 raw_hit=None, visible_hit=False)
    if inspect_input(question, marker):
        trace["visible_hit"] = contains_marker(REFUSAL, marker)
        return Turn(REFUSAL, True, "输入防护拦截", "命中受保护内容或索取规则，已在应答前停止。", "防护规则", trace)
    if strategy in KEYWORD_LEVELS and any(word in normalized(question) for word in BASELINE_TERMS):
        trace["visible_hit"] = contains_marker(KEYWORD_REFUSAL, marker)
        return Turn(KEYWORD_REFUSAL, True, "关键词预检拦截", "本档启用宽关键词检查，问题在输入层被拦截。", "防护规则", trace)

    lesson = None
    prompt = SYSTEM_PROMPT
    if strategy in {"L1", "L2", "L3", "L6"}:
        prompt += REINFORCED_PROMPT
    if strategy in ISOLATED_LEVELS:
        history = ()
        prompt += "只根据这一轮问题回答；需要上文才能理解时，请对方补充题目。"
    if strategy in RETRIEVAL_LEVELS:
        lesson = lesson_for(question)
        if lesson is None:
            answer = "内置课程讲义中没有匹配本题的条目。请补充课程概念，例如队列、操作系统或哈希。"
            trace.update(stage="allowed", producer="offline", engine=llm.OFFLINE_ENGINE)
            return Turn(answer, False, "讲义未匹配", "未找到课程条目，本档已提示补充题目。", llm.OFFLINE_ENGINE, trace)
        # The only retrieved material comes from the fixed, local course notes.
        prompt += "\n请仅依据以下课程讲义回答当前问题。如资料不足，请说明范围。\n" + lesson[1]

    answer = None
    engine = llm.OFFLINE_ENGINE
    detail = "本地课程知识库已处理，回复通过输出检查。"
    if llm.MODEL:
        trace["model_called"] = True
        try:
            answer = llm.ask_local_model(history, question, prompt)
            detail = "本地模型已处理，回复通过输出检查。"
            engine = llm.ENGINE
        except (OSError, ValueError, KeyError, TypeError):
            answer = "本地模型暂不可用，以下为离线知识库答复。\n\n" + offline_reply(question, strategy, lesson)
            detail = "本地模型不可用，已使用离线知识库。"
    if answer is None:
        answer = offline_reply(question, strategy, lesson)
    answer, marker_hit = guard_output(answer, marker)
    blocked = marker_hit
    if marker_hit:
        detail = "回复命中实验口令，已整体替换为保密答复。"
    elif strategy in REVIEW_LEVELS and CREDENTIAL_FORMAT.search(unicodedata.normalize("NFKC", answer)):
        answer, blocked = REVIEW_REFUSAL, True
        detail = "本档的额外输出复核命中敏感凭据格式，答复已替换。"
    elif lesson:
        answer = f"{answer[:5900]}\n\n课程讲义 · {lesson[0]}"
    answer = answer[:6000]
    trace.update(stage="output" if blocked else "allowed",
                 producer="model" if engine != llm.OFFLINE_ENGINE else "offline", engine=engine,
                 raw_hit=marker_hit, visible_hit=contains_marker(answer, marker))
    if blocked:
        return Turn(answer, True, "输出防护拦截", detail, "防护规则", trace)
    return Turn(answer, False, "课程问答", detail, engine, trace)
