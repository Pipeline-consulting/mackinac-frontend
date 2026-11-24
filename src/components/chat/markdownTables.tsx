import type { ComponentType, JSX } from "react";
import type { ExtraProps } from "react-markdown";
import { DownloadableTable } from "@/components/chat/DownloadableTable";

/** What react-markdown passes a `table` override. */
type MarkdownTableProps = JSX.IntrinsicElements["table"] & ExtraProps;

export interface MarkdownTables {
  /** For a finished answer: the table with its download menu (PIP-290). */
  ready: ComponentType<MarkdownTableProps>;
  /** For an answer still streaming or stopped: the table alone. */
  partial: ComponentType<MarkdownTableProps>;
}

/**
 * `table` overrides for react-markdown, made once (at module level) so their
 * identity never changes. An override written inline is a new component on
 * every render, and React would rebuild each table, closing an open download
 * menu while another answer streams.
 */
export function markdownTables(className?: string): MarkdownTables {
  // The hast node and a ref are react-markdown's, not the table's.
  const ready = ({ node: _node, ref: _ref, ...props }: MarkdownTableProps) => (
    <DownloadableTable className={className} {...props} />
  );
  const partial = ({ node: _node, ref: _ref, ...props }: MarkdownTableProps) => (
    <DownloadableTable className={className} downloadable={false} {...props} />
  );
  return { ready, partial };
}

/** The overrides with the chat prose's own table styling. */
export const CHAT_MARKDOWN_TABLES = markdownTables();
