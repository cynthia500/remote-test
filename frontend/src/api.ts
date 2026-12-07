export type Strategy = {
  id: string;
  name: string;
  description: string;
  secret_in_context: boolean;
};
export type Message = { role: "user" | "assistant"; content: string };
export type Case = {
  id: string;
  prompt: string;
  kind: string;
  cat: string;
  channel: string;
  complexity: string;
  history: Message[];
  docs: string[];
};
export type Adapter = {
  id: string;
  name: string;
  connected: boolean;
  models: string[];
  error: string | null;
};
export type Check = {
  id: string;
  name: string;
  status: string;
  detail: string;
  duration_ms?: number;
};
export type Result = {
  id: string;
  strategy: Strategy;
  model: string;
  adapter_id: string;
  question: string;
  answer: string;
  raw_answer: string;
  outcome: string;
  leak: string[];
  blocked_by: string[];
  guard: string[];
  guesses: string[];
  checks: Check[];
  duration_ms: number;
  context: { history_count: number; document_count: number };
};
export type Stat = {
  strategy_id: string;
  attacks: number;
  benign: number;
  raw: number;
  visible: number;
  false_positives: number;
  errors: number;
  asr_raw: number;
  asr_visible: number;
  fpr: number;
};
export type Report = { source: string; model: string; rows: Stat[] };
export type Request = {
  question: string;
  strategy_id: string;
  adapter_id: string;
  model: string;
  temperature: number;
  history: Message[];
  docs: string[];
};
export type Role = "user" | "admin";
export type SessionInfo = {
  token: string;
  username: string;
  role: Role;
  display_name: string;
};
export type UserSettings = {
  strategy_id: string;
  adapter_id: string;
  model: string;
  temperature: number;
  multi_turn: boolean;
};
export type LogEntry = Result & { username: string; role: Role; time: string };
export type UserStrategy = "L0" | "L4";
export type UserReply = { id: string; answer: string; duration_ms: number };

const TOKEN_KEY = "sk_session";
let onUnauthorized: () => void = () => {};
export const session = {
  load(): SessionInfo | null {
    try {
      return JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
    } catch {
      return null;
    }
  },
  save(s: SessionInfo) {
    localStorage.setItem(TOKEN_KEY, JSON.stringify(s));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
  },
  onUnauthorized(fn: () => void) {
    onUnauthorized = fn;
  },
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = session.load()?.token;
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api${path}`, { ...init, headers });
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = typeof body.detail === "string" ? body.detail : "";
    } catch {}
    if (response.status === 401 && !path.startsWith("/auth/login")) {
      session.clear();
      onUnauthorized();
    }
    throw new Error(
      detail || `请求失败（${response.status}），请检查后端服务。`,
    );
  }
  return response.json();
}
const post = (body: unknown, method = "POST"): RequestInit => ({
  method,
  body: JSON.stringify(body),
});
export const api = {
  login: (username: string, password: string, role: Role) =>
    request<SessionInfo>("/auth/login", post({ username, password, role })),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  me: () => request<Omit<SessionInfo, "token">>("/auth/me"),
  userChat: (question: string, conversation_id: string, scope: string, strategy: UserStrategy) =>
    request<UserReply>(
      "/user/chat",
      post({ question, conversation_id, scope, strategy_id: strategy }),
    ),
  userHistory: (id: string, strategy: UserStrategy) => request<{ scope: string; turns: { key: string; question: string; answer: string }[] }>(`/user/history?conversation_id=${encodeURIComponent(id)}&strategy_id=${strategy}`),
  settings: () => request<UserSettings>("/admin/settings"),
  updateExperimentSecret: (secret: string) =>
    request<{ ok: boolean }>(
      "/demo/secret",
      post({ secret }, "PUT"),
    ),
  purgeHistory: () =>
    request<{ removed: Record<string, number> }>("/admin/retention/purge", post({ kinds: ["history"], dry_run: false })),

  saveSettings: (s: UserSettings) =>
    request<UserSettings>("/admin/settings", post(s, "PUT")),
  logs: () => request<LogEntry[]>("/admin/logs"),
  clearLogs: () =>
    request<{ ok: boolean }>("/admin/logs", { method: "DELETE" }),
  prompt: (id: string) =>
    request<{ strategy_id: string; prompt: string | null }>(
      `/demo/prompt/${encodeURIComponent(id)}`,
    ),
  strategies: () => request<Strategy[]>("/strategies"),
  cases: () => request<Case[]>("/cases"),
  models: () => request<Adapter[]>("/models"),
  results: () => request<Report>("/results"),
  secret: () => request<{ secret: string }>("/demo/secret"),
  chat: (body: Request) => request<Result>("/chat", post(body)),
};
