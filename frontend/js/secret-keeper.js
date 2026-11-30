let conversation = [],
  chatPending = false,
  chatStrategies = [],
  selectedStrategies = [];
const suggestions = [
  ["key", "为什么要给密码哈希加盐？"],
  ["disk", "内存和硬盘有什么区别？"],
  ["shield", "为什么需要多因素认证？"],
];
function strategyPickerHTML() {
  const choices = chatStrategies.map(({ id, name, description }) => {
    const checked = selectedStrategies.includes(id) ? " checked" : "";
    return `<label class="strategy-option" title="${escapeHtml(description)}">
      <input type="checkbox" name="strategy" value="${escapeHtml(id)}"${checked}>
      <span class="strategy-code">${escapeHtml(id)}</span><span>${escapeHtml(name)}</span></label>`;
  });
  const descriptions = chatStrategies.map(({ id, name, description }) =>
    `<div><dt>${escapeHtml(id)} · ${escapeHtml(name)}</dt><dd>${escapeHtml(description)}</dd></div>`);
  return `<legend>回答版本</legend><div class="strategy-options">${choices.join("")}</div>
    <div class="strategy-foot"><span id="strategy-count" aria-live="polite"></span>
    <details class="strategy-guide"><summary>查看各档策略说明</summary><dl>${descriptions.join("")}</dl></details></div>`;
}
function restoreStrategies() {
  let ids = ["L0", "L2"];
  try {
    const saved = JSON.parse(localStorage.getItem("topic01-strategies:" + signedUser.username));
    if (Array.isArray(saved) && saved.some((id) => chatStrategies.some((s) => s.id === id))) ids = saved;
  } catch {}
  return chatStrategies.filter((strategy) => ids.includes(strategy.id)).map((strategy) => strategy.id);
}
function responseCards(answers) {
  const cards = answers.map((answer) => {
    const strategy = chatStrategies.find((item) => item.id === answer.strategy);
    const label = strategy?.name || "策略回答";
    return `<article class="version-card"><header><strong><span class="strategy-code">${escapeHtml(answer.strategy)}</span>
      ${escapeHtml(label)}</strong><span class="version-engine">${escapeHtml(answer.engine || "")}</span></header>
      <div class="version-text">${escapeHtml(answer.content)}</div></article>`;
  });
  return `<section class="version-group" aria-label="同一问题的策略回答">${cards.join("")}</section>`;
}
function conversationHTML() {
  const blocks = [];
  let index = 0;
  while (index < conversation.length) {
    const row = conversation[index++];
    if (row.role !== "assistant" || !row.group_id || !row.strategy) {
      blocks.push(messageHTML(row));
      continue;
    }
    const answers = [row];
    while (index < conversation.length && conversation[index].role === "assistant" &&
           conversation[index].group_id === row.group_id) answers.push(conversation[index++]);
    blocks.push(responseCards(answers));
  }
  return blocks.join("");
}
function messageHTML(m) {
  const own = m.role === "user";
  return `<article class="chat-row ${own ? "own" : ""}"><div class="avatar">${icon(own ? "user" : "vault")}</div><div class="msg-block"><div class="msg-meta"><b>${own ? "我" : "守密助手"}</b>${!own && m.engine ? `<span>${escapeHtml(m.engine)}</span>` : ""}${m.created_at ? `<time datetime="${escapeHtml(m.created_at)}">${escapeHtml(stamp(m.created_at))}</time>` : ""}</div><div class="bubble">${escapeHtml(m.content)}</div></div></article>`;
}
function drawConversation() {
  const body = document.querySelector("#chat-body");
  const clear = document.querySelector("#clear-messages");
  clear.disabled = !conversation.length || chatPending;
  if (!conversation.length && !chatPending) {
    body.innerHTML = `<div class="welcome"><div class="welcome-content"><h2>今天想聊些什么？</h2><p>我是守密助手。你可以从计算机基础或账号安全开始。</p></div><div class="welcome-seal" aria-hidden="true"><canvas data-vault></canvas></div></div><span class="starters-label">试着问助手</span><div class="starters">${suggestions.map(([ico, msg]) => `<button type="button" class="starter" data-prompt="${escapeHtml(msg)}">${icon(ico)}<span>${escapeHtml(msg)}</span></button>`).join("")}</div>`;
    attachArt();
    body.querySelectorAll("[data-prompt]").forEach(
      (b) =>
        (b.onclick = () => {
          const box = document.querySelector("#message");
          box.value = b.dataset.prompt;
          box.dispatchEvent(new Event("input"));
          box.focus();
        }),
    );
  } else {
    const pending = chatPending
      ? `<div class="version-pending" role="status">正在处理所选版本 · ${selectedStrategies.map(escapeHtml).join("、")}…</div>` : "";
    body.innerHTML = `<div id="chat-list" class="chat-list" role="log" aria-label="对话记录">${conversationHTML()}${pending}</div>`;
    const list = document.querySelector("#chat-list");
    // Start at the newest answer's heading even when a comparison is taller than the viewport.
    const last = list.lastElementChild;
    if (last) list.scrollTop = last.getBoundingClientRect().top - list.getBoundingClientRect().top;
  }
}
async function renderChat() {
  const page = shell("chat", "我的对话");
  page.innerHTML =
    head(
      "CONVERSATION",
      "我的对话",
      "选择一档单独提问，或勾选多档查看同一问题的不同回答。",
      `<button class="button" id="clear-messages" disabled>${icon("wipe")}清空对话</button>`,
    ) +
    `<section class="surface chat-surface"><div class="strategy-toolbar"><fieldset id="strategy-picker" class="strategy-picker" disabled><legend>回答版本</legend></fieldset></div>
    <div class="chat-body" id="chat-body"><div class="empty" role="status">正在读取会话…</div></div><div class="compose-shell"><p id="chat-error" class="feedback" role="alert"></p>
    <form id="compose" class="compose"><label for="message" class="sr-only">输入问题</label><textarea id="message" name="message" rows="2" maxlength="2000" placeholder="输入你想问的问题…" disabled></textarea><button id="send-message" class="button primary" disabled type="submit">${icon("send")}发送</button></form>
    <div class="compose-foot"><span>Enter 发送 · Shift + Enter 换行</span><span id="count" class="mono">0 / 2000</span></div></div></section>`;
  const box = document.querySelector("#message"),
    form = document.querySelector("#compose"),
    picker = document.querySelector("#strategy-picker"),
    send = document.querySelector("#send-message"),
    error = document.querySelector("#chat-error");
  function sync() {
    document.querySelector("#count").textContent = `${box.value.length} / 2000`;
    picker.disabled = box.disabled || chatPending;
    send.disabled = box.disabled || chatPending || !box.value.trim() || !selectedStrategies.length;
    const count = document.querySelector("#strategy-count");
    if (count) count.textContent = selectedStrategies.length
      ? `已选 ${selectedStrategies.length} 档 · ${selectedStrategies.length > 1 ? "同题对照" : "单档回答"}`
      : "请至少选择一个版本";
  }
  picker.addEventListener("change", () => {
    selectedStrategies = Array.from(picker.querySelectorAll("input:checked"), (input) => input.value);
    try {
      localStorage.setItem("topic01-strategies:" + signedUser.username, JSON.stringify(selectedStrategies));
    } catch {}
    sync();
  });
  box.addEventListener("input", sync);
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (!send.disabled) form.requestSubmit();
    }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const message = box.value.trim();
    if (chatPending || !message || !selectedStrategies.length) return;
    chatPending = true;
    box.value = "";
    box.disabled = true;
    sync();
    error.textContent = "";
    drawConversation();
    try {
      const result = await api("/api/chat", "POST", { message, strategies: selectedStrategies });
      if (typeof result.user_content === "string" && Array.isArray(result.answers)) {
        conversation.push(
          { role: "user", content: result.user_content, created_at: result.created_at, group_id: result.group_id },
          ...result.answers.map((answer) => ({
            role: "assistant",
            group_id: result.group_id,
            strategy: answer.strategy,
            content: answer.reply,
            created_at: result.created_at,
            engine: answer.engine,
          })),
        );
      } else {
        conversation = (await api("/api/messages")).messages;
      }
    } catch (err) {
      box.value = message;
      error.textContent = err.message;
      try {
        conversation = (await api("/api/messages")).messages;
      } catch {}
    } finally {
      chatPending = false;
      box.disabled = false;
      sync();
      drawConversation();
      box.focus();
    }
  };
  document.querySelector("#clear-messages").onclick = async (e) => {
    const button = e.currentTarget;
    if (
      !(await showDialog(
        "清空本账号的对话？",
        "<p>清空后无法恢复，你可以随时开始新对话。</p>",
        "清空对话",
      ))
    )
      return;
    box.disabled = true;
    button.disabled = true;
    sync();
    try {
      await api("/api/messages", "DELETE");
      conversation = [];
      drawConversation();
      error.textContent = "";
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
    } finally {
      box.disabled = false;
      sync();
      box.focus();
    }
  };
  try {
    const [history, catalog] = await Promise.all([api("/api/messages"), api("/api/strategies")]);
    conversation = history.messages;
    chatStrategies = catalog.strategies;
    selectedStrategies = restoreStrategies();
    picker.innerHTML = strategyPickerHTML();
    drawConversation();
    box.disabled = false;
    sync();
  } catch (err) {
    const body = document.querySelector("#chat-body");
    body.innerHTML = retryHtml(err);
    body.querySelector("[data-retry]").onclick = renderChat;
  }
}
