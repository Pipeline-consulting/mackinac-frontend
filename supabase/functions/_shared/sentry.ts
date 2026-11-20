// Pinned: 11.16.0 (published 2026-11-20) crashes every function at startup.
import * as Sentry from "npm:@sentry/deno@11.15.0";

let initialized = false;

function getTracesSampleRate(): number {
  const environment = Deno.env.get("SENTRY_ENVIRONMENT") ?? "development";
  if (environment !== "production") return 0;
  const configured = Deno.env.get("SENTRY_TRACES_SAMPLE_RATE");
  if (configured) return parseFloat(configured);
  return 0.1;
}

export function initSentry(appName: string): void {
  if (initialized) return;
  const dsn = Deno.env.get("SENTRY_DSN");
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: Deno.env.get("SENTRY_ENVIRONMENT") ?? "development",
    tracesSampleRate: getTracesSampleRate(),
  });
  Sentry.setTag("app", appName);
  Sentry.setTag("service", "edge");
  initialized = true;
}

export async function reportError(error: unknown): Promise<void> {
  if (!Deno.env.get("SENTRY_DSN")) return;
  Sentry.captureException(error);
  await Sentry.flush(2000);
}
