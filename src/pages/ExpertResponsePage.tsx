import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  POSITION_OPTIONS,
  PRIORITY_OPTIONS,
  type BillPriority,
  type McppPositionValue,
} from "@/data/bills";
import {
  POSITION_DEFINITIONS,
  PRIORITY_DEFINITIONS,
  PRIORITY_DEFINITIONS_NOTE,
  type BillDefinition,
} from "@/data/billDefinitions";
import { cn } from "@/lib/utils";

const POSITIONS = new Set(POSITION_OPTIONS.map((o) => o.value));

interface ExpertRequestContext {
  billDisplay: string;
  billTitle: string;
  statusLabel: string;
  summary: string | null;
  summaryUnavailable: boolean;
  assignerName: string | null;
  assignerNote: string | null;
  expertName: string;
  fullTextUrl: string | null;
}

type ErrorCode =
  | "invalid"
  | "expired"
  | "already_answered"
  | "cancelled"
  | "error";

async function invokeJson<T>(
  name: string,
  body: Record<string, unknown>
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as T;

  let payload: { error?: string; code?: string } | null =
    data && typeof data === "object"
      ? (data as { error?: string; code?: string })
      : null;
  const context = (error as { context?: unknown }).context;
  if (!payload && context instanceof Response) {
    try {
      payload = (await context.clone().json()) as {
        error?: string;
        code?: string;
      };
    } catch {
      payload = null;
    }
  } else if (
    !payload &&
    context &&
    typeof context === "object" &&
    "error" in (context as object)
  ) {
    payload = context as { error?: string; code?: string };
  }
  const err = new Error(payload?.error || error.message || "Request failed");
  (err as Error & { code?: string }).code = payload?.code;
  throw err;
}

export default function ExpertResponsePage() {
  const [params] = useSearchParams();
  const token = (params.get("token") ?? "").trim();
  const positionParam = params.get("position");
  const initialPosition =
    positionParam && POSITIONS.has(positionParam as McppPositionValue)
      ? (positionParam as McppPositionValue)
      : null;

  const [position, setPosition] = useState<McppPositionValue | null>(
    initialPosition
  );
  const [priority, setPriority] = useState<BillPriority | null>(null);
  const [reasoning, setReasoning] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const requestQuery = useQuery({
    queryKey: ["expert-response", token],
    enabled: Boolean(token),
    retry: false,
    queryFn: () =>
      invokeJson<ExpertRequestContext>("get-expert-request", { token }),
  });

  const submit = useMutation({
    mutationFn: () => {
      if (!position) throw new Error("Choose a position");
      if (!priority) throw new Error("Choose a priority");
      return invokeJson<{ ok: boolean }>("submit-expert-response", {
        token,
        position,
        priority,
        reasoning,
      });
    },
    onSuccess: () => setSubmitted(true),
  });

  const errorCode = useMemo((): ErrorCode | null => {
    if (!token) return "invalid";
    if (!requestQuery.error) return null;
    const code = (requestQuery.error as Error & { code?: string }).code;
    if (
      code === "invalid" ||
      code === "expired" ||
      code === "already_answered" ||
      code === "cancelled"
    ) {
      return code;
    }
    return "error";
  }, [token, requestQuery.error]);

  const data = requestQuery.data;

  return (
    <main className="min-h-screen bg-[#e9edf2] text-slate-900">
      <div className="mx-auto max-w-[580px] px-4 py-10">
        <div className="mb-6 flex justify-center">
          <img
            src="/lovable-uploads/logo.svg"
            alt="Mackinac Center"
            className="h-auto w-40"
          />
        </div>

        {requestQuery.isLoading && (
          <div className="flex items-center justify-center gap-2 rounded-xl border bg-white p-10 text-sm text-muted-foreground shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading bill…
          </div>
        )}

        {errorCode && (
          <ErrorCard code={errorCode} />
        )}

        {submitted && (
          <div className="rounded-xl border bg-white p-8 shadow-sm">
            <h1 className="text-xl font-bold tracking-tight">Thank you</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Your recommendation was saved. Government Affairs will set the
              official MCPP position from here.
            </p>
          </div>
        )}

        {data && !submitted && !errorCode && (
          <div className="rounded-xl border bg-white p-8 shadow-sm space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {data.billDisplay}
                {data.statusLabel ? ` · ${data.statusLabel}` : ""}
              </p>
              <h1 className="text-[19px] font-bold tracking-tight">
                {data.billTitle}
              </h1>
              <p
                className={cn(
                  "text-[13.5px] leading-relaxed text-slate-600",
                  data.summaryUnavailable && "italic"
                )}
              >
                {data.summaryUnavailable
                  ? "A generated summary is not yet available for this bill. Please read the full bill text before taking a position."
                  : data.summary}
              </p>
              {data.fullTextUrl && (
                <a
                  href={data.fullTextUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-sm font-semibold text-sky-700 hover:underline"
                >
                  Read the full bill text →
                </a>
              )}
            </div>

            {data.assignerNote && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  {data.assignerName
                    ? `${data.assignerName.split(" ")[0]}'s note`
                    : "Note"}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {data.assignerNote}
                </p>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide">
                  Position
                </p>
                <div className="flex flex-col gap-1.5">
                  {POSITION_OPTIONS.map((option) => (
                    <ChoiceButton
                      key={option.value}
                      selected={position === option.value}
                      selectedClassName={
                        option.value === "oppose"
                          ? "bg-red-700 text-white border-red-700"
                          : "bg-slate-900 text-white border-slate-900"
                      }
                      description={definitionOf(POSITION_DEFINITIONS, option.value)}
                      onClick={() => setPosition(option.value)}
                    >
                      {option.label}
                    </ChoiceButton>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide">
                    Priority
                  </p>
                  <p className="text-xs text-slate-500">
                    {PRIORITY_DEFINITIONS_NOTE}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  {PRIORITY_OPTIONS.map((option) => (
                    <ChoiceButton
                      key={option.value}
                      selected={priority === option.value}
                      selectedClassName="bg-slate-900 text-white border-slate-900"
                      description={definitionOf(PRIORITY_DEFINITIONS, option.value)}
                      onClick={() => setPriority(option.value)}
                    >
                      {option.label}
                    </ChoiceButton>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Reasoning{" "}
                <span className="font-medium text-slate-400">· optional</span>
              </p>
              <Textarea
                value={reasoning}
                onChange={(e) => setReasoning(e.target.value)}
                placeholder="Why this position?"
                className="min-h-[84px] text-[13.5px]"
              />
            </div>

            {submit.isError && (
              <p className="text-sm text-destructive">
                {(submit.error as Error).message || "Could not save your answer."}
              </p>
            )}

            <Button
              type="button"
              className="h-11 px-6 text-sm font-semibold"
              disabled={!position || priority == null || submit.isPending}
              onClick={() => submit.mutate()}
            >
              {submit.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Save
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}

function definitionOf(
  definitions: readonly BillDefinition[],
  value: string
): string | null {
  return definitions.find((item) => item.value === value)?.definition ?? null;
}

function ChoiceButton({
  selected,
  selectedClassName,
  description,
  onClick,
  children,
}: {
  selected: boolean;
  selectedClassName: string;
  /** What the choice means (PIP-1327), under its label. */
  description?: string | null;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg border px-3.5 py-2.5 text-left text-[13.5px] font-semibold text-slate-700",
        selected ? selectedClassName : "border-slate-300 bg-white"
      )}
    >
      {children}
      {selected ? " ✓" : ""}
      {description && (
        <span
          className={cn(
            "mt-0.5 block text-xs font-normal leading-snug",
            selected ? "text-white/80" : "text-slate-500"
          )}
        >
          {description}
        </span>
      )}
    </button>
  );
}

function ErrorCard({ code }: { code: ErrorCode }) {
  const copy: Record<ErrorCode, { title: string; body: string }> = {
    invalid: {
      title: "This link is not valid",
      body: "The request may have been cancelled, or the link is incomplete. Ask Government Affairs to send a new request.",
    },
    expired: {
      title: "This link has expired",
      body: "Position requests expire after 30 days. Ask Government Affairs to send a new request.",
    },
    already_answered: {
      title: "This request was already answered",
      body: "Your earlier recommendation is on file. If something changed, ask Government Affairs to send a new request.",
    },
    cancelled: {
      title: "This request was cancelled",
      body: "Government Affairs cancelled this ask. If you still want to weigh in, they can send a new request.",
    },
    error: {
      title: "Something went wrong",
      body: "Try refreshing the page. If it keeps happening, ask Government Affairs to send the request again.",
    },
  };
  const { title, body } = copy[code];
  return (
    <div className="rounded-xl border bg-white p-8 shadow-sm">
      <h1 className="text-xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
    </div>
  );
}
