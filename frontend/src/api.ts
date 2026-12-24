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
export type UserStrategy = "L0" | "L1" | "L2";
export const isUserStrategy = (id: string): id is UserStrategy =>
  id === "L0" || id === "L1" || id === "L2";
export const displayUserStrategy = (id: string) => id;
export type RetentionPolicy = {
  log_hours: number;
  history_hours: number;
  max_logs: number;
  interval_minutes: number;
  automatic: boolean;
};
export type CleanupCategory = "logs" | "history" | "sessions";
export type CleanupRequest = {
  categories: CleanupCategory[];
  older_than_hours: number | null;
};
export type CleanupCounts = Record<CleanupCategory | "turns", number>;
export type RetentionStatus = {
  policy: RetentionPolicy;
  records: {
    id: string;
    time: number;
    source: "manual" | "auto";
    counts: CleanupCounts;
  }[];
  last_auto: number | null;
  audit: { count: number; oldest: string | null };
  history: { threads: number; turns: number; oldest_hours: number };
  sessions: { active: number; expired: number; admins: number };
  database: { file: string; bytes: number; revision: number };
};
export type UserReply = { id: string; answer: string; duration_ms: number };

type ServerRetentionPolicy = {
  log_ttl_hours: number;
  history_ttl_hours: number;
  log_max_rows: number;
  interval_minutes: number;
  auto_purge: boolean;
};
type PurgeResult = { removed: Record<CleanupCategory, number>; turns: number };
type PurgeEvent = PurgeResult & { id: string; time: string; actor: string };
type ServerRetention = {
  policy: ServerRetentionPolicy;
  data: {
    logs: { rows: number; oldest: string | null };
    history: {
      threads: number;
      turns: number;
      oldest_idle_hours: number | null;
    };
    sessions: { active: number; expired: number; admin: number };
    database: RetentionStatus["database"];
  };
  sweeper: { last_run: string | null };
};
export type UserHistory = {
  scope: string;
  turns: { key: string; question: string; answer: string }[];
};

const toPolicy = (p: ServerRetentionPolicy): RetentionPolicy => ({
  log_hours: p.log_ttl_hours,
  history_hours: p.history_ttl_hours,
  max_logs: p.log_max_rows,
  interval_minutes: p.interval_minutes,
  automatic: p.auto_purge,
});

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
  if (init?.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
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
async function purge(
  body: CleanupRequest,
  dryRun: boolean,
): Promise<CleanupCounts> {
  const result = await request<PurgeResult>(
    "/admin/retention/purge",
    post({
      kinds: body.categories,
      older_than_hours: body.older_than_hours,
      dry_run: dryRun,
    }),
  );
  return { ...result.removed, turns: result.turns };
}

export const api = {
  login: (username: string, password: string, role: Role) =>
    request<SessionInfo>("/auth/login", post({ username, password, role })),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  me: () => request<Omit<SessionInfo, "token">>("/auth/me"),
  documentChat(question: string, conversationId: string, scope: string, file: File, strategy: UserStrategy) {
    const body = new FormData();
    body.append("question", question);
    body.append("file", file);
    const params = new URLSearchParams({ conversation_id: conversationId, scope, strategy_id: strategy });
    return request<UserReply>("/user/document-chat?" + params, { method: "POST", body });
  },
  userChat: (
    question: string,
    conversationId: string,
    scope: string,
    strategy: UserStrategy,
  ) =>
    request<UserReply>(
      "/user/chat",
      post({
        question,
        conversation_id: conversationId,
        scope,
        strategy_id: strategy,
      }),
    ),
  userHistory: (conversationId: string, strategy: UserStrategy) =>
    request<UserHistory>(
      "/user/history?" +
        new URLSearchParams({
          conversation_id: conversationId,
          strategy_id: strategy,
        }),
    ),
  retention: async (): Promise<RetentionStatus> => {
    const [{ policy, data, sweeper }, events] = await Promise.all([
      request<ServerRetention>("/admin/retention"),
      request<PurgeEvent[]>("/admin/retention/events"),
    ]);
    return {
      policy: toPolicy(policy),
      records: events.map((event) => ({
        id: event.id,
        time: Date.parse(event.time) / 1000,
        source: event.actor === "自动清理" ? "auto" : "manual",
        counts: { ...event.removed, turns: event.turns },
      })),
      last_auto: sweeper.last_run ? Date.parse(sweeper.last_run) / 1000 : null,
      audit: { count: data.logs.rows, oldest: data.logs.oldest },
      history: {
        threads: data.history.threads,
        turns: data.history.turns,
        oldest_hours: data.history.oldest_idle_hours ?? 0,
      },
      sessions: {
        active: data.sessions.active,
        expired: data.sessions.expired,
        admins: data.sessions.admin,
      },
      database: data.database,
    };
  },
  saveRetention: async (policy: RetentionPolicy) => {
    const result = await request<{ policy: ServerRetentionPolicy }>(
      "/admin/retention",
      post(
        {
          log_ttl_hours: policy.log_hours,
          history_ttl_hours: policy.history_hours,
          log_max_rows: policy.max_logs,
          interval_minutes: policy.interval_minutes,
          auto_purge: policy.automatic,
        },
        "PUT",
      ),
    );
    return toPolicy(result.policy);
  },
  previewCleanup: (body: CleanupRequest) => purge(body, true),
  cleanExpired: (body: CleanupRequest) => purge(body, false),
  settings: () => request<UserSettings>("/admin/settings"),
  updateExperimentSecret: (secret: string) =>
    request<{ changed: boolean; revision: number }>(
      "/demo/secret",
      post({ secret }, "PUT"),
    ),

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
