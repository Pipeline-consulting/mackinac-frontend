import * as Sentry from "@sentry/react";
import { env } from "@/lib/env";

export function initSentry(appName: string) {
  const dsn = env.VITE_SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: env.VITE_SENTRY_ENVIRONMENT ?? "development",
    release: env.VITE_SENTRY_RELEASE,
    sendDefaultPii: false,
    tracesSampleRate: import.meta.env.PROD ? 0.1 : 0,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true }),
    ],
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: import.meta.env.PROD ? 0.1 : 0,
  });

  Sentry.setTag("app", appName);
  Sentry.setTag("service", "web");
}

export { Sentry };
