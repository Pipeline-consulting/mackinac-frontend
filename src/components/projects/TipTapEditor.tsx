import { useEditor, EditorContent, Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useCallback, useRef } from "react";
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
  X,
  Download,
} from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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

function EditorToolbar({ editor, isSaving, onClose, title }: { editor: Editor | null; isSaving?: boolean; onClose?: () => void; title?: string }) {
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

  const addLink = useCallback(() => {
    const previousUrl = editor.getAttributes("link").href;
    const url = window.prompt("URL", previousUrl);
    
    if (url === null) return;
    
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }, [editor]);

  return (
    <div className="flex items-center gap-0.5 px-4 py-2 border-b border-border flex-wrap">
      {/* Undo/Redo */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        className="h-8 w-8 p-0"
      >
        <Undo className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        className="h-8 w-8 p-0"
      >
        <Redo className="h-4 w-4" />
      </Button>

      <Separator orientation="vertical" className="h-6 mx-1" />

      {/* Text formatting */}
      <Toggle
        size="sm"
        pressed={editor.isActive("bold")}
        onPressedChange={() => editor.chain().focus().toggleBold().run()}
        aria-label="Bold"
        className="h-8 w-8 p-0"
      >
        <Bold className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("italic")}
        onPressedChange={() => editor.chain().focus().toggleItalic().run()}
        aria-label="Italic"
        className="h-8 w-8 p-0"
      >
        <Italic className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("underline")}
        onPressedChange={() => editor.chain().focus().toggleUnderline().run()}
        aria-label="Underline"
        className="h-8 w-8 p-0"
      >
        <UnderlineIcon className="h-4 w-4" />
      </Toggle>

      <Separator orientation="vertical" className="h-6 mx-1" />

      {/* Headings */}
      <Toggle
        size="sm"
        pressed={editor.isActive("heading", { level: 1 })}
        onPressedChange={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        aria-label="Heading 1"
        className="h-8 w-8 p-0"
      >
        <Heading1 className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("heading", { level: 2 })}
        onPressedChange={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        aria-label="Heading 2"
        className="h-8 w-8 p-0"
      >
        <Heading2 className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("heading", { level: 3 })}
        onPressedChange={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        aria-label="Heading 3"
        className="h-8 w-8 p-0"
      >
        <Heading3 className="h-4 w-4" />
      </Toggle>

      <Separator orientation="vertical" className="h-6 mx-1" />

      {/* Lists */}
      <Toggle
        size="sm"
        pressed={editor.isActive("bulletList")}
        onPressedChange={() => editor.chain().focus().toggleBulletList().run()}
        aria-label="Bullet List"
        className="h-8 w-8 p-0"
      >
        <List className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("orderedList")}
        onPressedChange={() => editor.chain().focus().toggleOrderedList().run()}
        aria-label="Numbered List"
        className="h-8 w-8 p-0"
      >
        <ListOrdered className="h-4 w-4" />
      </Toggle>

      <Separator orientation="vertical" className="h-6 mx-1" />

      {/* Blockquote and Link */}
      <Toggle
        size="sm"
        pressed={editor.isActive("blockquote")}
        onPressedChange={() => editor.chain().focus().toggleBlockquote().run()}
        aria-label="Blockquote"
        className="h-8 w-8 p-0"
      >
        <Quote className="h-4 w-4" />
      </Toggle>
      <Toggle
        size="sm"
        pressed={editor.isActive("link")}
        onPressedChange={addLink}
        aria-label="Link"
        className="h-8 w-8 p-0"
      >
        <LinkIcon className="h-4 w-4" />
      </Toggle>

      <Separator orientation="vertical" className="h-6 mx-1" />

      {/* Horizontal rule */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        className="h-8 w-8 p-0"
      >
        <Minus className="h-4 w-4" />
      </Button>

      <div className="flex items-center gap-1 ml-auto pl-2">
        {isSaving && (
          <span className="text-xs text-muted-foreground flex items-center gap-1.5 mr-1">
            <Loader2 className="h-3 w-3 animate-spin" />
            Saving...
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Download">
              <Download className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={downloadTxt}>Download as TXT</DropdownMenuItem>
            <DropdownMenuItem onClick={downloadPdf}>Download as PDF</DropdownMenuItem>
            <DropdownMenuItem onClick={downloadDocx}>Download as DOCX</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {onClose && (
          <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

// Convert Markdown to HTML for TipTap (improved: code blocks, inline code, list wrapping)
function markdownToHtml(markdown: string): string {
  if (!markdown) return "";

  const codeBlocks: string[] = [];
  const CODE_PLACEHOLDER = "\x00CODEBLOCK\x00";

  // 1. Protect fenced code blocks so they are not mangled by bold/italic
  let html = markdown.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(code.replace(/</g, "&lt;").replace(/>/g, "&gt;"));
    return `${CODE_PLACEHOLDER}${idx}`;
  });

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
      trimmed.startsWith("</")
    ) {
      return line;
    }
    return `<p>${trimmed}</p>`;
  }).join("\n");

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

  return (
    <div className="flex flex-col h-full">
      <EditorToolbar editor={editor} isSaving={isSaving} onClose={onClose} title={title} />
      <div className="flex-1 overflow-auto">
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
    </div>
  );
}
