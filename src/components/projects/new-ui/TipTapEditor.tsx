import { createPortal } from "react-dom";
import { useEditor, EditorContent, Editor } from "@tiptap/react";
import { env } from "@/lib/env";
import { researchFetch } from "@/lib/apiAuth";
import { supabase } from "@/integrations/supabase/client";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useCallback, useRef, useState } from "react";
import { SearchHighlight, updateSearchHighlight } from "../tiptapSearchHighlight";
import { useDocumentTextSearch } from "@/hooks/useDocumentTextSearch";
import { useInDocumentSearchShortcut } from "@/hooks/useInDocumentSearchShortcut";
import { scrollToMatch } from "@/utils/textHighlighter";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Undo,
  Redo,
  Minus,
  Loader2,
  Download,
  MoreHorizontal,
  BookOpen,
  ExternalLink,
  Highlighter,
  FileText,
  StickyNote,
  Search,
  ChevronUp,
  ChevronDown,
  X,
} from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";

interface TipTapEditorProps {
  content: string;
  onChange: (content: string) => void;
  placeholder?: string;
  title?: string;
  onTitleChange?: (title: string) => void;
  isSaving?: boolean;
  onClose?: () => void;
}

type ToolbarBtn = {
  key: string;
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  isToggle?: boolean;
  onClick: () => void;
};
type ToolbarDef = ToolbarBtn | { key: string; isSep: true };

// Estimated widths for overflow calculation (px)
const BTN_W = 34; // 32px button + 2px gap
const SEP_W = 11; // separator with mx-1 margins + gap
const DOWNLOAD_W = 126; // "Download" button width
const ELLIPSIS_W = 36; // "..." button width

function EditorToolbar({
  editor,
  isSaving,
  title,
  searchOpen,
  onOpenSearch,
  onCloseSearch,
  searchInputRef,
  searchQuery,
  onSearchChange,
  matchCount,
  currentMatch,
  onPrevious,
  onNext,
}: {
  editor: Editor | null;
  isSaving?: boolean;
  title?: string;
  searchOpen: boolean;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  matchCount: number;
  currentMatch: number;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(9999);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    ro.observe(el);
    setContainerWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const addLink = useCallback(() => {
    if (!editor) return;
    const url = window.prompt("URL", editor.getAttributes("link").href);
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }, [editor]);

  if (!editor) return null;

  const filename = title || "document";

  const downloadTxt = () => {
    const blob = new Blob([editor.getText()], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPdf = () => {
    const html = editor.getHTML();
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html><head><title>${filename}</title><style>body{font-family:Georgia,serif;max-width:700px;margin:40px auto;padding:0 20px;line-height:1.6;color:#111;}h1,h2,h3{margin-top:1.5em;}@media print{body{margin:0;}}</style></head><body>${html}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
    win.close();
  };

  const downloadDocx = async () => {
    const json = editor.getJSON();
    const paragraphs: Paragraph[] = [];
    for (const node of json.content ?? []) {
      if (node.type === "heading") {
        const level = node.attrs?.level ?? 1;
        const text = node.content?.map((c: any) => c.text ?? "").join("") ?? "";
        paragraphs.push(new Paragraph({
          text,
          heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
        }));
      } else if (node.type === "paragraph") {
        const runs: TextRun[] = (node.content ?? []).map((c: any) => new TextRun({
          text: c.text ?? "",
          bold: c.marks?.some((m: any) => m.type === "bold"),
          italics: c.marks?.some((m: any) => m.type === "italic"),
          underline: c.marks?.some((m: any) => m.type === "underline") ? {} : undefined,
        }));
        paragraphs.push(new Paragraph({ children: runs.length ? runs : [new TextRun("")] }));
      } else if (node.type === "bulletList" || node.type === "orderedList") {
        for (const item of node.content ?? []) {
          const text = item.content?.flatMap((p: any) => p.content?.map((c: any) => c.text ?? "") ?? []).join("") ?? "";
          paragraphs.push(new Paragraph({ text, bullet: { level: 0 } }));
        }
      }
    }
    const doc = new Document({ sections: [{ children: paragraphs }] });
    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.docx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const items: ToolbarDef[] = [
    { key: "undo", label: "Undo", icon: <Undo className="h-4 w-4" />, disabled: !editor.can().undo(), onClick: () => editor.chain().focus().undo().run() },
    { key: "redo", label: "Redo", icon: <Redo className="h-4 w-4" />, disabled: !editor.can().redo(), onClick: () => editor.chain().focus().redo().run() },
    { key: "sep1", isSep: true },
    { key: "bold", label: "Bold", icon: <Bold className="h-4 w-4" />, active: editor.isActive("bold"), isToggle: true, onClick: () => editor.chain().focus().toggleBold().run() },
    { key: "italic", label: "Italic", icon: <Italic className="h-4 w-4" />, active: editor.isActive("italic"), isToggle: true, onClick: () => editor.chain().focus().toggleItalic().run() },
    { key: "underline", label: "Underline", icon: <UnderlineIcon className="h-4 w-4" />, active: editor.isActive("underline"), isToggle: true, onClick: () => editor.chain().focus().toggleUnderline().run() },
    { key: "sep2", isSep: true },
    { key: "h1", label: "Heading 1", icon: <Heading1 className="h-4 w-4" />, active: editor.isActive("heading", { level: 1 }), isToggle: true, onClick: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
    { key: "h2", label: "Heading 2", icon: <Heading2 className="h-4 w-4" />, active: editor.isActive("heading", { level: 2 }), isToggle: true, onClick: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { key: "h3", label: "Heading 3", icon: <Heading3 className="h-4 w-4" />, active: editor.isActive("heading", { level: 3 }), isToggle: true, onClick: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { key: "sep3", isSep: true },
    { key: "bullet", label: "Bullet List", icon: <List className="h-4 w-4" />, active: editor.isActive("bulletList"), isToggle: true, onClick: () => editor.chain().focus().toggleBulletList().run() },
    { key: "ordered", label: "Numbered List", icon: <ListOrdered className="h-4 w-4" />, active: editor.isActive("orderedList"), isToggle: true, onClick: () => editor.chain().focus().toggleOrderedList().run() },
    { key: "sep4", isSep: true },
    { key: "blockquote", label: "Blockquote", icon: <Quote className="h-4 w-4" />, active: editor.isActive("blockquote"), isToggle: true, onClick: () => editor.chain().focus().toggleBlockquote().run() },
    { key: "link", label: "Link", icon: <LinkIcon className="h-4 w-4" />, active: editor.isActive("link"), isToggle: true, onClick: addLink },
    { key: "sep5", isSep: true },
    { key: "hr", label: "Divider", icon: <Minus className="h-4 w-4" />, onClick: () => editor.chain().focus().setHorizontalRule().run() },
  ];

  // Compute which items fit before overflowing into "..."
  const widths = items.map((item) => ("isSep" in item ? SEP_W : BTN_W));
  const totalW = widths.reduce((a, b) => a + b, 0);
  // Reserve space for: 32px padding + 8px gap before right section + download button
  const reserved = 32 + 8 + DOWNLOAD_W + (searchOpen ? 290 : 34);
  const available = containerWidth - reserved;
  const needsEllipsis = totalW > available;
  const effectiveAvailable = needsEllipsis ? available - ELLIPSIS_W : available;

  let cutoffIndex = items.length;
  if (needsEllipsis) {
    let cum = 0;
    for (let i = 0; i < items.length; i++) {
      cum += widths[i];
      if (cum > effectiveAvailable) {
        cutoffIndex = i;
        // Don't end on a separator
        while (cutoffIndex > 0 && "isSep" in items[cutoffIndex - 1]) cutoffIndex--;
        break;
      }
    }
  }

  const visibleItems = items.slice(0, cutoffIndex);
  const overflowItems = items.slice(cutoffIndex).filter((item): item is ToolbarBtn => !("isSep" in item));

  return (
    <div ref={containerRef} className="flex items-center gap-0.5 px-4 py-2 border-b border-border overflow-hidden">
      {visibleItems.map((item) => {
        if ("isSep" in item) {
          return <Separator key={item.key} orientation="vertical" className="h-6 mx-1" />;
        }
        if (item.isToggle) {
          return (
            <Toggle
              key={item.key}
              size="sm"
              pressed={item.active ?? false}
              onPressedChange={item.onClick}
              disabled={item.disabled}
              aria-label={item.label}
              className="h-8 w-8 p-0"
            >
              {item.icon}
            </Toggle>
          );
        }
        return (
          <Button
            key={item.key}
            variant="ghost"
            size="sm"
            onClick={item.onClick}
            disabled={item.disabled}
            aria-label={item.label}
            className="h-8 w-8 p-0"
          >
            {item.icon}
          </Button>
        );
      })}

      {needsEllipsis && overflowItems.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 shrink-0" aria-label="More options">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {overflowItems.map((item) => (
              <DropdownMenuItem
                key={item.key}
                onClick={item.onClick}
                disabled={item.disabled}
                className={item.active ? "bg-accent" : ""}
              >
                <span className="mr-2 flex items-center">{item.icon}</span>
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <div className="flex items-center gap-1 ml-auto pl-2 shrink-0">
        {isSaving && (
          <span className="text-xs text-muted-foreground flex items-center gap-1.5 mr-1">
            <Loader2 className="h-3 w-3 animate-spin" />
            Saving...
          </span>
        )}
        {searchOpen ? (
          <div className="relative flex h-8 w-72 max-w-[36vw] items-center">
            <Search className="absolute left-2 z-10 h-4 w-4 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") onCloseSearch();
                if (event.key === "Enter") {
                  if (event.shiftKey) onPrevious();
                  else onNext();
                }
              }}
              placeholder="Search document..."
              aria-label="Search document"
              className="h-8 pl-8 pr-20"
            />
            {searchQuery && (
              <span className="absolute right-10 text-xs text-muted-foreground" aria-live="polite">
                {matchCount > 0 ? `${currentMatch + 1}/${matchCount}` : "0 matches"}
              </span>
            )}
            <div className="absolute right-0 flex items-center">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onPrevious} disabled={matchCount === 0} aria-label="Previous match">
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onNext} disabled={matchCount === 0} aria-label="Next match">
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onCloseSearch} aria-label="Close document search">
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onOpenSearch} aria-label="Search document" title="Search document">
            <Search className="h-4 w-4" />
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="h-8 gap-1.5">
              <Download className="h-4 w-4" />
              Download
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={downloadTxt}>Download as TXT</DropdownMenuItem>
            <DropdownMenuItem onClick={downloadPdf}>Download as PDF</DropdownMenuItem>
            <DropdownMenuItem onClick={downloadDocx}>Download as DOCX</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

// Render simple inline markdown (bold, italic, inline code, links) inside a
// single line of text. Used for table cell contents where we don't want the
// full block-level pipeline to run.
function renderInlineMarkdown(text: string): string {
  let out = text;
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*(.+?)\*/g, "<em>$1</em>");
  out = out.replace(/__(.+?)__/g, "<strong>$1</strong>");
  out = out.replace(/_(.+?)_/g, "<em>$1</em>");
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return out;
}

// Convert a GFM-style markdown table into an HTML <table>. Expects the block
// to already be isolated: a header row, a separator row like |---|---|, then
// zero or more body rows.
function convertMarkdownTable(block: string): string {
  const rows = block.split("\n").filter((l) => l.trim().length > 0);
  if (rows.length < 2) return block;
  const splitRow = (row: string) => {
    let trimmed = row.trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
    return trimmed.split("|").map((c) => c.trim());
  };
  const header = splitRow(rows[0]);
  const bodyRows = rows.slice(2).map(splitRow);
  const thead = `<thead><tr>${header
    .map((c) => `<th>${renderInlineMarkdown(c)}</th>`)
    .join("")}</tr></thead>`;
  const tbody = bodyRows.length
    ? `<tbody>${bodyRows
        .map(
          (cells) =>
            `<tr>${cells
              .map((c) => `<td>${renderInlineMarkdown(c)}</td>`)
              .join("")}</tr>`
        )
        .join("")}</tbody>`
    : "";
  return `<table>${thead}${tbody}</table>`;
}

// Convert Markdown to HTML for TipTap (improved: code blocks, inline code, list wrapping, tables)
function markdownToHtml(markdown: string): string {
  if (!markdown) return "";

  const codeBlocks: string[] = [];
  const CODE_PLACEHOLDER = "\x00CODEBLOCK\x00";
  const tables: string[] = [];
  const TABLE_PLACEHOLDER = "\x00TABLE\x00";

  // 1. Protect fenced code blocks so they are not mangled by bold/italic
  let html = markdown.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(code.replace(/</g, "&lt;").replace(/>/g, "&gt;"));
    return `${CODE_PLACEHOLDER}${idx}`;
  });

  // 1b. Detect and extract GFM tables (header row + |---| separator + body
  // rows). Replacing with a placeholder keeps the other transforms from
  // mangling pipe characters, bold markers, etc. inside table cells.
  html = html.replace(
    /(^|\n)((?:[ \t]*\|[^\n]*\|[ \t]*\n)(?:[ \t]*\|[ \t:\-|]+\|[ \t]*\n)(?:[ \t]*\|[^\n]*\|[ \t]*(?:\n|$))+)/g,
    (_match, lead, block) => {
      const idx = tables.length;
      tables.push(convertMarkdownTable(block));
      return `${lead}${TABLE_PLACEHOLDER}${idx}\n`;
    }
  );

  // 2. Inline code (before bold/italic so * inside code is preserved)
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // 3. Headings
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");

  // 4. Horizontal rules (line that is only --- or ***)
  html = html.replace(/^---$/gm, "<hr>");
  html = html.replace(/^\*\*\*$/gm, "<hr>");

  // 5. Bold and Italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/__(.+?)__/g, "<strong>$1</strong>");
  html = html.replace(/_(.+?)_/g, "<em>$1</em>");

  // 6. Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  // 7. Blockquotes
  html = html.replace(/^> (.+)$/gm, "<blockquote><p>$1</p></blockquote>");

  // 8. Ordered and unordered lists -> <li>, then wrap consecutive <li> in <ul>/<ol>
  html = html.replace(/^(\d+)\. (.+)$/gm, "<li>$2</li>");
  html = html.replace(/^[-*] (.+)$/gm, "<li>$1</li>");

  // Wrap consecutive <li> lines in <ul>
  const lines = html.split("\n");
  const out: string[] = [];
  let listBuffer: string[] = [];
  const flushList = (wrapTag: "ul" | "ol" = "ul") => {
    if (listBuffer.length > 0) {
      out.push(`<${wrapTag}>${listBuffer.join("")}</${wrapTag}>`);
      listBuffer = [];
    }
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^<li>/.test(trimmed) && trimmed.endsWith("</li>")) {
      listBuffer.push(trimmed);
    } else {
      flushList();
      if (trimmed) out.push(line);
      else out.push("");
    }
  }
  flushList();
  html = out.join("\n");

  // 9. Restore fenced code blocks
  html = html.replace(new RegExp(`${CODE_PLACEHOLDER}(\\d+)`, "g"), (_, idx) => {
    const code = codeBlocks[parseInt(idx, 10)];
    return code != null ? `<pre><code>${code}</code></pre>` : "";
  });

  // 10. Paragraphs - wrap plain text lines that are not already block elements
  html = html.split("\n").map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return "";
    if (
      trimmed.startsWith("<h") ||
      trimmed.startsWith("<hr") ||
      trimmed.startsWith("<blockquote") ||
      trimmed.startsWith("<li") ||
      trimmed.startsWith("<ul") ||
      trimmed.startsWith("<ol") ||
      trimmed.startsWith("<pre") ||
      trimmed.startsWith("<code") ||
      trimmed.startsWith("<table") ||
      trimmed.startsWith("</") ||
      trimmed.startsWith(TABLE_PLACEHOLDER)
    ) {
      return line;
    }
    return `<p>${trimmed}</p>`;
  }).join("\n");

  // 11. Restore tables (after paragraph wrapping so they aren't wrapped in <p>)
  html = html.replace(new RegExp(`${TABLE_PLACEHOLDER}(\\d+)`, "g"), (_, idx) => {
    const table = tables[parseInt(idx, 10)];
    return table != null ? table : "";
  });

  return html;
}

// Convert TipTap HTML to Markdown
function htmlToMarkdown(html: string): string {
  if (!html) return "";
  
  // Create a temporary element to parse HTML
  const temp = document.createElement("div");
  temp.innerHTML = html;
  
  function processNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || "";
    }
    
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    
    const element = node as Element;
    const tagName = element.tagName.toLowerCase();
    const children = Array.from(node.childNodes).map(processNode).join("");
    
    switch (tagName) {
      case "h1":
        return `# ${children}\n\n`;
      case "h2":
        return `## ${children}\n\n`;
      case "h3":
        return `### ${children}\n\n`;
      case "p":
        return children ? `${children}\n\n` : "";
      case "strong":
        return `**${children}**`;
      case "em":
        return `*${children}*`;
      case "u":
        return children; // Markdown doesn't support underline natively
      case "a":
        const href = element.getAttribute("href") || "";
        return `[${children}](${href})`;
      case "blockquote":
        return children.split("\n").filter(Boolean).map(line => `> ${line.trim()}`).join("\n") + "\n\n";
      case "ul":
        return children;
      case "ol":
        return children;
      case "li":
        const parent = element.parentElement;
        if (parent?.tagName.toLowerCase() === "ol") {
          const index = Array.from(parent.children).indexOf(element) + 1;
          return `${index}. ${children.trim()}\n`;
        }
        return `- ${children.trim()}\n`;
      case "hr":
        return "---\n\n";
      case "br":
        return "\n";
      case "pre":
        return "```\n" + children.trim() + "\n```\n\n";
      case "code": {
        const parentTag = element.parentElement?.tagName.toLowerCase();
        if (parentTag === "pre") return children; // pre will wrap with ```
        return "`" + children.replace(/`/g, "\\`") + "`";
      }
      case "table": {
        const rows = Array.from(element.querySelectorAll("tr"));
        if (rows.length === 0) return "";
        const renderRow = (tr: Element) =>
          Array.from(tr.children).map((cell) =>
            Array.from(cell.childNodes).map(processNode).join("").trim().replace(/\|/g, "\\|")
          );
        const firstRow = renderRow(rows[0]);
        const firstHasTh = Array.from(rows[0].children).some(
          (c) => c.tagName.toLowerCase() === "th"
        );
        const header = firstRow;
        const bodyRows = (firstHasTh ? rows.slice(1) : rows.slice(1)).map(renderRow);
        // If the first row is not a header, synthesize an empty header so the
        // resulting markdown is still valid GFM.
        const headerLine = `| ${header.join(" | ")} |`;
        const separator = `| ${header.map(() => "---").join(" | ")} |`;
        const bodyLines = bodyRows.map((r) => `| ${r.join(" | ")} |`);
        return `\n${headerLine}\n${separator}\n${bodyLines.join("\n")}\n\n`;
      }
      case "thead":
      case "tbody":
      case "tr":
      case "th":
      case "td":
        // Handled inside the "table" case above.
        return "";
      default:
        return children;
    }
  }
  
  let markdown = processNode(temp);
  
  // Clean up extra newlines
  markdown = markdown.replace(/\n{3,}/g, "\n\n");
  markdown = markdown.trim();
  
  return markdown;
}

export function TipTapEditor({ content, onChange, placeholder = "Start writing...", title, onTitleChange, isSaving, onClose }: TipTapEditorProps) {
  const lastEmitted = useRef<string>(content);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [linkPreview, setLinkPreview] = useState<{ title: string; url: string; rect: DOMRect } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  const scheduleClose = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setLinkPreview(null), 150);
  }, []);

  const handleEditorMouseOver = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a');
    if (!anchor) {
      scheduleClose();
      return;
    }
    cancelClose();
    const url = anchor.getAttribute('href') || '';
    const title = anchor.textContent?.trim() || url;
    setLinkPreview({ title, url, rect: anchor.getBoundingClientRect() });
  }, [cancelClose, scheduleClose]);

  const {
    searchQuery,
    matchCount,
    currentMatchIndex,
    setSearchQuery,
    setMatchCount,
    clear: clearSearch,
    next: nextMatch,
    previous: previousMatch,
  } = useDocumentTextSearch();

  const openSearch = useCallback(() => setIsSearchOpen(true), []);
  const closeSearch = useCallback(() => {
    setIsSearchOpen(false);
    clearSearch();
  }, [clearSearch]);

  useEffect(() => {
    if (!isSearchOpen) return;
    const frame = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isSearchOpen]);

  useInDocumentSearchShortcut(containerRef, searchInputRef, openSearch);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: "text-primary underline cursor-pointer",
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
      SearchHighlight,
    ],
    content: markdownToHtml(content),
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      const markdown = htmlToMarkdown(html);
      lastEmitted.current = markdown;
      onChange(markdown);
    },
    editorProps: {
      attributes: {
        class: "prose prose-sm sm:prose dark:prose-invert max-w-none focus:outline-none min-h-[300px] px-6 py-4",
      },
    },
  });

  // Only sync content from outside (e.g. version selection), not our own onChange emissions
  useEffect(() => {
    if (editor && content !== lastEmitted.current) {
      lastEmitted.current = content;
      editor.commands.setContent(markdownToHtml(content));
    }
  }, [content, editor]);

  useEffect(() => {
    if (!editor) return;
    updateSearchHighlight(editor, searchQuery, currentMatchIndex, setMatchCount);
  }, [editor, searchQuery, currentMatchIndex, setMatchCount]);

  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      const timer = setTimeout(() => scrollToMatch(currentMatchIndex), 50);
      return () => clearTimeout(timer);
    }
  }, [currentMatchIndex, searchQuery]);

  return (
    <div ref={containerRef} tabIndex={-1} className="flex flex-col h-full outline-none">
      <EditorToolbar
        editor={editor}
        isSaving={isSaving}
        title={title}
        searchOpen={isSearchOpen}
        onOpenSearch={openSearch}
        onCloseSearch={closeSearch}
        searchInputRef={searchInputRef}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        matchCount={matchCount}
        currentMatch={currentMatchIndex}
        onPrevious={previousMatch}
        onNext={nextMatch}
      />
      <div className="flex-1 overflow-auto" onMouseOver={handleEditorMouseOver} onMouseLeave={scheduleClose}>
        {onTitleChange !== undefined && (
          <input
            type="text"
            value={title ?? ""}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Untitled"
            className="w-full px-6 pt-6 pb-2 text-2xl font-bold bg-transparent outline-none placeholder:text-muted-foreground/40"
          />
        )}
        <EditorContent editor={editor} className="h-full" />
      </div>
      {linkPreview && createPortal(
        <LinkPreviewCard
          title={linkPreview.title}
          url={linkPreview.url}
          rect={linkPreview.rect}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        />,
        document.body
      )}
    </div>
  );
}

function getDomain(url: string): string | null {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return null; }
}

function extractDocId(url: string): string | null {
  const match = url.match(/\/(regulation|document)\/([a-f0-9]{24})/i);
  return match ? match[2] : null;
}

function extractResourcePopout(url: string): { type: string; id: string } | null {
  try {
    const u = new URL(url, "https://x");
    const type = u.searchParams.get("type");
    const id = u.searchParams.get("id");
    if (type && id && u.pathname.includes("resource-popout")) return { type, id };
  } catch { /* ignore */ }
  return null;
}

type DocMeta = { title: string; date: string; snippet: string };
const docMetaCache = new Map<string, DocMeta | null>();

async function fetchLivePreview(url: string): Promise<DocMeta | null> {
  try {
    const base = env.VITE_API_BASE_URL || "https://mackinac-backend-production.up.railway.app";
    const res = await researchFetch(`${base}/projects/link-preview?url=${encodeURIComponent(url)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return { title: data.title ?? "", date: data.date ?? "", snippet: data.snippet ?? "" };
  } catch {
    return null;
  }
}

async function fetchLinkMeta(url: string): Promise<DocMeta | null> {
  if (docMetaCache.has(url)) return docMetaCache.get(url) ?? null;

  const docId = extractDocId(url);

  if (docId) {
    const base = env.VITE_API_BASE_URL || "https://mackinac-backend-production.up.railway.app";
    try {
      const res = await researchFetch(`${base}/documents/${docId}`);
      if (!res.ok) { docMetaCache.set(url, null); return null; }
      const data = await res.json();
      const raw = data.raw_data || {};
      const title = raw.title || raw.Title || "";
      const date = raw.last_updated || raw.date || raw.updated_at || raw.published_date || "";
      const rawContent =
        typeof raw.content === "string"
          ? raw.content
          : typeof raw.html_content?.text_content === "string"
            ? raw.html_content.text_content
            : "";
      const snippet = rawContent.replace(/<[^>]*>/g, "").trim().slice(0, 220);
      const meta: DocMeta = { title, date, snippet };
      docMetaCache.set(url, meta);
      return meta;
    } catch {
      docMetaCache.set(url, null);
      return null;
    }
  }

  const popout = extractResourcePopout(url);
  if (popout?.type === "highlight") {
    try {
      const { data } = await supabase
        .from("highlights")
        .select("text, note, created_at")
        .eq("id", popout.id)
        .maybeSingle();
      if (data) {
        const snippet = data.text?.trim().slice(0, 220) ?? "";
        const meta: DocMeta = { title: "", date: data.created_at ?? "", snippet };
        docMetaCache.set(url, meta);
        return meta;
      }
    } catch { /* fall through */ }
    docMetaCache.set(url, null);
    return null;
  }

  if (popout?.type === "note") {
    try {
      const { data } = await supabase
        .from("project_notes")
        .select("title, content, created_at")
        .eq("id", popout.id)
        .maybeSingle();
      if (data) {
        const snippet = data.content?.trim().slice(0, 220) ?? "";
        const meta: DocMeta = { title: data.title ?? "", date: data.created_at ?? "", snippet };
        docMetaCache.set(url, meta);
        return meta;
      }
    } catch { /* fall through */ }
    docMetaCache.set(url, null);
    return null;
  }

  if (popout?.type === "pdf") {
    try {
      const { data } = await supabase
        .from("project_files")
        .select("name, created_at, ai_text")
        .eq("id", popout.id)
        .maybeSingle();
      if (data) {
        const snippet = data.ai_text?.trim().slice(0, 220) ?? "";
        const meta: DocMeta = { title: data.name ?? "", date: data.created_at ?? "", snippet };
        docMetaCache.set(url, meta);
        return meta;
      }
    } catch { /* fall through */ }
    docMetaCache.set(url, null);
    return null;
  }

  if (url.startsWith("http")) {
    let baseUrl = url;
    try {
      const u = new URL(url);
      baseUrl = u.origin + u.pathname;
    } catch { /* keep original */ }
    try {
      const { data, error } = await supabase
        .from("project_links")
        .select("title, added_at, url_archives(description, published_date, author)")
        .ilike("url", `${baseUrl}%`)
        .limit(1);
      const row = !error && Array.isArray(data) ? data[0] ?? null : null;
      const archive = row?.url_archives ?? null;

      if (row && archive?.description) {
        const meta: DocMeta = {
          title: row.title,
          date: archive.published_date || row.added_at,
          snippet: archive.description,
        };
        docMetaCache.set(url, meta);
        return meta;
      }

      const live = await fetchLivePreview(url);
      if (live && (live.title || live.date || live.snippet)) {
        const meta: DocMeta = {
          title: row?.title || live.title,
          date: archive?.published_date || row?.added_at || live.date,
          snippet: live.snippet,
        };
        docMetaCache.set(url, meta);
        return meta;
      }

      if (row) {
        const meta: DocMeta = {
          title: row.title,
          date: archive?.published_date || row.added_at,
          snippet: "",
        };
        docMetaCache.set(url, meta);
        return meta;
      }
    } catch { /* fall through */ }
    docMetaCache.set(url, null);
    return null;
  }

  return null;
}

function formatDate(raw: string): string {
  if (!raw) return "";
  try {
    return new Date(raw).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return raw;
  }
}

function LinkPreviewCard({ title, url, rect, onMouseEnter, onMouseLeave }: {
  title: string; url: string; rect: DOMRect;
  onMouseEnter: () => void; onMouseLeave: () => void;
}) {
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [loading, setLoading] = useState(false);

  const popout = extractResourcePopout(url);
  const isHighlight = popout?.type === "highlight";
  const isPdf = popout?.type === "pdf";
  const isNote = popout?.type === "note";
  const isInternal = !isNote && (Boolean(extractDocId(url)) || Boolean(url && !url.startsWith("http")));
  const domain = !isInternal && !isHighlight && !isPdf && !isNote ? getDomain(url) : null;

  useEffect(() => {
    if (!url) return;
    setLoading(true);
    fetchLinkMeta(url).then((m) => { setMeta(m); setLoading(false); });
  }, [url]);

  const displayTitle = meta?.title || title;
  const dateStr = meta?.date ? formatDate(meta.date) : "";
  const left = Math.min(rect.left, window.innerWidth - 336);

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        position: "fixed",
        left,
        top: rect.top,
        transform: "translateY(calc(-100% - 8px))",
        zIndex: 9999,
        width: "320px",
      }}
      className="rounded-md border bg-popover text-popover-foreground shadow-md p-3 space-y-2"
    >
      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
          <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          <span>Loading preview…</span>
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold leading-snug line-clamp-2">{displayTitle}</p>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {isHighlight ? (
              <><Highlighter className="h-3 w-3 shrink-0" /><span className="truncate">Highlight</span></>
            ) : isPdf ? (
              <><FileText className="h-3 w-3 shrink-0" /><span className="truncate">PDF</span></>
            ) : isNote ? (
              <><StickyNote className="h-3 w-3 shrink-0" /><span className="truncate">Note</span></>
            ) : isInternal ? (
              <><BookOpen className="h-3 w-3 shrink-0" /><span className="truncate">Michigan Law</span></>
            ) : domain ? (
              <><ExternalLink className="h-3 w-3 shrink-0" /><span className="truncate">{domain}</span></>
            ) : null}
            {dateStr && <span className="ml-auto shrink-0 text-[10px]">{dateStr}</span>}
          </div>
          {meta?.snippet && (
            <p className="text-xs text-muted-foreground leading-relaxed line-clamp-4">
              {isHighlight ? <><em>"{meta.snippet}"</em></> : meta.snippet}
            </p>
          )}
        </>
      )}
    </div>
  );
}
