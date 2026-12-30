import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAskJackChat } from "@/hooks/useAskJackChat";
import { useNewUI } from "@/hooks/useNewUI";
import type { AskJackPage } from "@/types/askJack";

type Slot = AskJackPage["item"]["kind"];

interface AskJackPanelValue {
  /** Testers of the new UI only, until the refresh is released (PIP-1565). */
  available: boolean;
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  /** What is on screen now: an open bill or document, else the list behind it. */
  page: AskJackPage | null;
  setPage: (slot: Slot, page: AskJackPage | null) => void;
}

const PanelContext = createContext<AskJackPanelValue | null>(null);
// Apart from the panel state: it changes with every word of an answer, and the
// pages that only register what they show must not render that often.
const ChatContext = createContext<ReturnType<typeof useAskJackChat> | null>(null);

/** Above the routes, so a chat goes on when the reader opens another bill. */
export function AskJackProvider({ children }: { children: ReactNode }) {
  const { enabled } = useNewUI();
  const chat = useAskJackChat();
  const [open, setOpen] = useState(false);
  const [pages, setPages] = useState<Partial<Record<Slot, AskJackPage | null>>>({});

  const panel = useMemo<AskJackPanelValue>(
    () => ({
      available: enabled,
      isOpen: enabled && open,
      setOpen,
      page: pages.bill ?? pages.library_doc ?? pages.bill_list ?? pages.library_list ?? null,
      setPage: (slot, page) => setPages((prev) => ({ ...prev, [slot]: page })),
    }),
    [enabled, open, pages]
  );

  return (
    <PanelContext.Provider value={panel}>
      <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>
    </PanelContext.Provider>
  );
}

export function useAskJack() {
  const value = useContext(PanelContext);
  if (!value) throw new Error("useAskJack must be used within AskJackProvider");
  return value;
}

export function useAskJackConversation() {
  const value = useContext(ChatContext);
  if (!value) throw new Error("useAskJackConversation must be used within AskJackProvider");
  return value;
}

/** A screen says what it shows; `null` when it shows nothing to ask about. */
export function useAskJackPage(slot: Slot, page: AskJackPage | null) {
  const value = useContext(PanelContext);
  const setPage = value?.setPage;
  const enabled = value?.available ?? false;
  // By content, so a page rebuilt on each render registers once.
  const key = enabled && page ? JSON.stringify(page) : null;
  // `setPage` changes identity with the panel state but always does the same thing.
  useEffect(() => {
    setPage?.(slot, key ? (JSON.parse(key) as AskJackPage) : null);
    return () => setPage?.(slot, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot, key]);
}
