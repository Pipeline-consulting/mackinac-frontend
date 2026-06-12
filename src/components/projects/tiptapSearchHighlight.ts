import type { Editor } from "@tiptap/core";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { scrollToMatch } from "@/utils/textHighlighter";

export interface SearchHighlightStorage {
  searchQuery: string;
  currentMatchIndex: number;
  onMatchesFound?: (count: number) => void;
}

const searchHighlightPluginKey = new PluginKey("searchHighlight");

function buildDecorations(
  doc: Parameters<typeof DecorationSet.create>[0],
  searchQuery: string,
  currentMatchIndex: number
): { decorations: DecorationSet; matchCount: number } {
  if (!searchQuery.trim()) {
    return { decorations: DecorationSet.empty, matchCount: 0 };
  }

  const regex = new RegExp(
    searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    "gi"
  );
  const inlineDecorations: Decoration[] = [];
  let matchCount = 0;

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(node.text)) !== null) {
      const from = pos + match.index;
      const to = from + match[0].length;
      const isActive = matchCount === currentMatchIndex;
      inlineDecorations.push(
        Decoration.inline(from, to, {
          class: isActive
            ? "bg-amber-400 dark:bg-amber-600"
            : "bg-yellow-200 dark:bg-yellow-900",
          "data-search-match": String(matchCount),
        })
      );
      matchCount++;
    }
  });

  return {
    decorations: DecorationSet.create(doc, inlineDecorations),
    matchCount,
  };
}

export const SearchHighlight = Extension.create<object, SearchHighlightStorage>({
  name: "searchHighlight",

  addStorage() {
    return {
      searchQuery: "",
      currentMatchIndex: 0,
      onMatchesFound: undefined,
    };
  },

  addProseMirrorPlugins() {
    const extension = this;

    return [
      new Plugin({
        key: searchHighlightPluginKey,
        state: {
          init(_, { doc }) {
            const { decorations, matchCount } = buildDecorations(
              doc,
              extension.storage.searchQuery,
              extension.storage.currentMatchIndex
            );
            extension.storage.onMatchesFound?.(matchCount);
            return decorations;
          },
          apply(tr, oldDecorations, _oldState, newState) {
            const shouldUpdate =
              tr.docChanged ||
              tr.getMeta(searchHighlightPluginKey) === "update";

            if (!shouldUpdate) return oldDecorations;

            const { decorations, matchCount } = buildDecorations(
              newState.doc,
              extension.storage.searchQuery,
              extension.storage.currentMatchIndex
            );
            extension.storage.onMatchesFound?.(matchCount);
            return decorations;
          },
        },
        props: {
          decorations(state) {
            return searchHighlightPluginKey.getState(state);
          },
        },
      }),
    ];
  },

  onUpdate() {
    const { searchQuery, currentMatchIndex } = this.storage;
    if (searchQuery && currentMatchIndex >= 0) {
      requestAnimationFrame(() => scrollToMatch(currentMatchIndex));
    }
  },
});

export function updateSearchHighlight(
  editor: Editor | null,
  searchQuery: string,
  currentMatchIndex: number,
  onMatchesFound?: (count: number) => void
) {
  if (!editor) return;
  editor.storage.searchHighlight.searchQuery = searchQuery;
  editor.storage.searchHighlight.currentMatchIndex = currentMatchIndex;
  editor.storage.searchHighlight.onMatchesFound = onMatchesFound;
  editor.view.dispatch(
    editor.view.state.tr.setMeta(searchHighlightPluginKey, "update")
  );
}
