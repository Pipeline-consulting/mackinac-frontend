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
    }
  | {
      /** Any document the Library opens: a law, rule, opinion, article, analysis or bill text. */
      kind: "library_doc";
      id: string;
    }
  | {
      kind: "library_list";
      filters: string;
      total: number;
      /** In screen order. The list shows fewer than the Research API's limit of 25. */
      visible_ids: string[];
    }
  | {
      /** A project, with the document open in it (PIP-1674). The project chat only. */
      kind: "project";
      id: string;
      document_id: string | null;
      /** The output template chosen in the project chat. */
      template_id: string | null;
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
