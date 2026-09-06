type RuntimeEnv = Partial<Record<string, string>>;

function readRuntimeEnv(): RuntimeEnv {
  if (typeof window === "undefined") return {};
  const maybeEnv = (window as unknown as { env?: unknown }).env;
  if (!maybeEnv || typeof maybeEnv !== "object") return {};
  return maybeEnv as RuntimeEnv;
}

const runtimeEnv = readRuntimeEnv();

function read(key: string): string | undefined {
  const runtimeValue = runtimeEnv[key];
  if (typeof runtimeValue === "string" && runtimeValue.length > 0) return runtimeValue;

  const viteValue = (import.meta.env as Record<string, unknown>)[key];
  if (typeof viteValue === "string" && viteValue.length > 0) return viteValue;

  return undefined;
}

export const env = {
  VITE_API_BASE_URL: read("VITE_API_BASE_URL"),
  VITE_WS_URL: read("VITE_WS_URL"),
  VITE_SUPABASE_URL: read("VITE_SUPABASE_URL"),
  VITE_SUPABASE_ANON_KEY: read("VITE_SUPABASE_ANON_KEY"),
  VITE_CHAT_MODELS: read("VITE_CHAT_MODELS"),
  VITE_SENTRY_DSN: read("VITE_SENTRY_DSN"),
  VITE_SENTRY_ENVIRONMENT: read("VITE_SENTRY_ENVIRONMENT"),
  VITE_SENTRY_RELEASE: read("VITE_SENTRY_RELEASE"),
  VITE_ENABLE_AGENTIC_CHAT: read("VITE_ENABLE_AGENTIC_CHAT"),
} as const;

export function isAgenticChatEnabled(): boolean {
  const value = env.VITE_ENABLE_AGENTIC_CHAT?.trim().toLowerCase();
  return value === "true" || value === "1" || value === "yes";
}

