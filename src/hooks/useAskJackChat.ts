import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
import { askJackTitle } from "@/lib/askJack";
import type { AssistantChatAction } from "@/lib/projectAssistantApi";
import type { AskJackItem, AskJackPage } from "@/types/askJack";
import { addStreamStep } from "@/utils/streamStatus";

export interface AskJackSource {
  id?: string;
  title?: string;
  url?: string;
  type?: string;
}

export interface AskJackMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** What was on screen when the question was asked; kept for a retry. */
  page: AskJackPage | null;
  isStreaming?: boolean;
  startedAt?: number;
  steps?: readonly string[];
  stopped?: boolean;
  errorText?: string;
  sources?: AskJackSource[];
  /** A document edit or a task draft the answer made in a project (PIP-1674). */
  action?: AssistantChatAction;
  /** Loaded from a saved chat, not answered in this visit. */
  fromHistory?: boolean;
}

export interface AskJackChatOptions {
  /** Called once, when an answer changed a document or drafted a task. */
  onAction?: (action: AssistantChatAction) => void;
  /** Where the chat's id is kept in this browser, so it is shown again on the next visit. */
  storageKey?: string;
}

function remembered(storageKey: string | undefined): string | null {
  try {
    return storageKey ? window.localStorage.getItem(storageKey) : null;
  } catch {
    return null;
  }
}

function remember(storageKey: string | undefined, conversationId: string | null) {
  if (!storageKey) return;
  try {
    if (conversationId) window.localStorage.setItem(storageKey, conversationId);
    else window.localStorage.removeItem(storageKey);
  } catch {
    // Private browsing: the chat still works, it is just not shown again.
  }
}

/** Lists the chat in the normal chat history. A failure does not stop the answer. */
async function saveTitle(userId: string, conversationId: string, title: string) {
  const { error } = await supabase.from("agent_conversations").upsert(
    {
      user_id: userId,
      external_conversation_id: conversationId,
      conversation_url: `/chat?conversation=${conversationId}`,
      title,
    },
    { onConflict: "user_id,external_conversation_id" }
  );
  if (error) console.error("Failed to save the chat title:", error);
}

/**
 * The Ask JACK conversation (PIP-1090): the same agent and saved history as
 * the Chat page, plus what the reader has on screen.
 */
export function useAskJackChat({ onAction, storageKey }: AskJackChatOptions = {}) {
  const { user } = useAuth();
  const userId = user?.id;
  const [messages, setMessages] = useState<AskJackMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [webSearch, setWebSearch] = useState(true);
  /** The request streaming right now. Set synchronously, so a double click sends once. */
  const controllerRef = useRef<AbortController | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setMessages([]);
    setConversationId(null);
    setIsLoading(false);
    setDraft("");
  }, []);

  // One user's chat never shows for the next one to sign in.
  useEffect(() => reset, [userId, storageKey, reset]);

  // The chat this browser last had here, if any.
  useEffect(() => {
    const saved = remembered(storageKey);
    if (!userId || !saved) return;
    let current = true;
    api
      .getConversation(userId, saved)
      .then((conversation) => {
        if (!current || controllerRef.current) return;
        const loaded = conversation.messages
          .filter((message) => message.role === "user" || message.role === "assistant")
          .map((message): AskJackMessage => {
            const item = message.page_context?.items?.at(-1) as AskJackItem | undefined;
            return {
              id: crypto.randomUUID(),
              role: message.role as AskJackMessage["role"],
              content: message.content,
              page: item ? { label: message.page_context?.label ?? "", item } : null,
              stopped: message.stopped,
              sources: message.sources,
              action: message.action as AssistantChatAction | undefined,
              fromHistory: true,
            };
          });
        // Not over a question asked while this was loading.
        setMessages((prev) => (prev.length > 0 ? prev : loaded));
        setConversationId((prev) => prev ?? saved);
      })
      .catch(() => remember(storageKey, null));
    return () => {
      current = false;
    };
  }, [userId, storageKey]);

  const newChat = () => {
    remember(storageKey, null);
    reset();
  };

  const run = async (question: string, page: AskJackPage | null, chatId: string) => {
    if (!userId) return;
    const answerId = crypto.randomUUID();
    const update = (change: (message: AskJackMessage) => Partial<AskJackMessage>) =>
      setMessages((prev) =>
        prev.map((message) => (message.id === answerId ? { ...message, ...change(message) } : message))
      );
    setMessages((prev) => [
      ...prev,
      { id: answerId, role: "assistant", content: "", page, isStreaming: true, startedAt: Date.now() },
    ]);
    setIsLoading(true);
    const controller = new AbortController();
    controllerRef.current = controller;

    await api.simpleChatStream(
      userId,
      question,
      chatId,
      undefined,
      undefined,
      undefined,
      undefined,
      webSearch,
      false,
      (data) => {
        if (data.field === "answer") update((message) => ({ content: message.content + data.content }));
      },
      (status) => update((message) => ({ steps: addStreamStep(message.steps, status) })),
      (data) => {
        update(() => ({
          content: data.answer,
          sources: data.sources ?? [],
          action: data.action,
          isStreaming: false,
        }));
        if (data.action) onActionRef.current?.(data.action);
      },
      undefined,
      (error) => update(() => ({ errorText: error, isStreaming: false })),
      {
        mode: "agentic",
        signal: controller.signal,
        onAnswerReset: () => update(() => ({ content: "" })),
        pageContext: page ? { items: [page.item] } : undefined,
      }
    );
    // A newer request, or a new chat, owns the loading state by now.
    if (controllerRef.current !== controller) return;
    controllerRef.current = null;
    setIsLoading(false);
  };

  const send = (text: string, page: AskJackPage | null) => {
    const question = text.trim();
    if (!question || !userId || controllerRef.current) return;
    const chatId = conversationId ?? `conv_${crypto.randomUUID()}`;
    if (!conversationId) {
      setConversationId(chatId);
      remember(storageKey, chatId);
      void saveTitle(userId, chatId, askJackTitle(page?.label ?? "", question));
    }
    setDraft("");
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "user", content: question, page }]);
    void run(question, page, chatId);
  };

  /** Asks the last question again, about the page it was first asked on. */
  const retry = () => {
    const question = [...messages].reverse().find((message) => message.role === "user");
    if (!question || !conversationId || controllerRef.current) return;
    setMessages((prev) => prev.slice(0, -1));
    void run(question.content, question.page, conversationId);
  };

  const stop = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setIsLoading(false);
    setMessages((prev) =>
      prev.map((message) => (message.isStreaming ? { ...message, isStreaming: false, stopped: true } : message))
    );
  };

  return {
    messages,
    conversationId,
    isLoading,
    draft,
    setDraft,
    webSearch,
    toggleWebSearch: () => setWebSearch((on) => !on),
    send,
    retry,
    stop,
    newChat,
  };
}
