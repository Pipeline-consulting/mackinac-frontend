/**
 * What the reader has on screen, sent with an Ask JACK question (PIP-1090).
 * Ids only: the Research API loads the content itself. Same shape as
 * `backend/agentic_chat/page_context.py`.
 */
export type AskJackItem =
  | {
      kind: "bill";
      id: string;
      /** The text version showing, when the Full text tab is open. */
      document_id: string | null;
      active_tab: string;
    }
  | {
      kind: "bill_list";
      filters: string;
      total: number;
      /** In screen order, at most `MAX_VISIBLE_BILLS`. */
      visible_ids: string[];
    };

/** An item with the name the panel shows for it. */
export interface AskJackPage {
  label: string;
  item: AskJackItem;
}

/** The last item is the one on screen. */
export interface PageContextPayload {
  items: AskJackItem[];
}
