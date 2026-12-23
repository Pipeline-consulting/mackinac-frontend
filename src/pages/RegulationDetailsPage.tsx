import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { RegulationTabs } from "@/components/RegulationTabs";
import { 
  ArrowLeft, 
  ExternalLink, 
  FileText, 
  RefreshCw, 
  Loader2, 
  ThumbsUp, 
  ThumbsDown,
  BookOpen,
  Calendar,
  Building,
  User,
  Tag,
  Globe,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  MessageCircle,
  Search,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { ContentParser } from "@/components/ContentParser";
import { DocumentSearch } from "@/components/DocumentSearch";
import { SaveToProjectDialog, type SaveTarget } from "@/components/feed/SaveToProjectDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { HighlightedContent } from "@/components/highlights/HighlightedContent";
import { MACDocumentFormatter } from "@/components/MACDocumentFormatter";
import { MCLDocumentFormatter } from "@/components/MCLDocumentFormatter";
import { MclSectionFrame } from "@/components/mcl-navigation/MclSectionNav";
import { mclNavigationSection } from "@/utils/mclNavigation";
import type { MclSectionRef } from "@/lib/api";
import { ConstitutionDocumentFormatter } from "@/components/ConstitutionDocumentFormatter";
import { NonCurrentDocumentBanner } from "@/components/NonCurrentMarker";
import { MackinacArticleFormatter } from "@/components/MackinacArticleFormatter";
import { FiscalAnalysisFormatter } from "@/components/FiscalAnalysisFormatter";
import { AskJackButton } from "@/components/ask-jack/AskJackButton";
import { AskJackPanel } from "@/components/ask-jack/AskJackPanel";
import { useAskJack, useAskJackPage } from "@/contexts/AskJackContext";
import { libraryDocPage } from "@/lib/askJack";
import { cn } from "@/lib/utils";
import "@/styles/legal-document.css";
import { useDocument } from "@/hooks/useDocument";
import { summaryErrorMessage, useSummary, useWriteDocumentSummary } from "@/hooks/useSummary";
import { formatLocalDate } from "@/utils/dateUtils";
import { api, MCL_SOURCE_ID } from "@/lib/api";
import { formatDocumentBySource } from "@/utils/documentFormatter";
import { documentOriginalUrl } from "@/utils/originalSource";
import { fiscalViewerChrome, isFiscalAnalysisDocument } from "@/utils/formatFiscalAnalysis";
import { billViewerChrome, isBillDocument } from "@/utils/formatBillDocument";
import { BillTextFormatter } from "@/components/BillTextFormatter";
import { AgOpinionFormatter } from "@/components/AgOpinionFormatter";
import {
  agOpinionMclSections,
  agOpinionViewerChrome,
  historicalAgFormatterFields,
  isAgOpinionDocument,
} from "@/utils/formatAgOpinion";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";
import { useViewHistory } from "@/contexts/ViewHistoryContext";
import { useProjects } from "@/contexts/ProjectsContext";

interface Regulation {
  id: string;
  title: string;
  department?: string;
  bureau?: string;
  section_number?: string;
  last_updated?: string;
  effective_status?: string;
  source_url?: string;
  content?: string;
  source?: string;
  metadata?: {
    title?: string;
    department?: string;
    bureau?: string;
    section_number?: string;
    last_updated?: string;
    effective_status?: string;
    source_url?: string;
  };
}

interface AICommentary {
  id: string;
  expert: string;
  type: string;
  date: string;
  content: string;
}

/** The element that scrolls the page: the layout's container, or the document. */
function scrollContainerOf(element: HTMLElement | null): Element | null {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return document.scrollingElement;
}

/**
 * The page for one record, mounted afresh for each record, so stepping to
 * another MCL section (PIP-1562) starts with its own search, highlights and
 * feedback instead of the last section's.
 */
export function RegulationDetailsRoute() {
  const { id } = useParams<{ id: string }>();
  const { isOpen: askJackOpen } = useAskJack();
  // The chat is outside the keyed page, so it stays while another section loads.
  return (
    <>
      {/* `h-full`: the page inside fills its parent and scrolls on its own. */}
      <div className={cn("h-full", askJackOpen && "lg:pr-[400px]")}>
        <RegulationDetailsPage key={id} />
      </div>
      {askJackOpen && (
        <AskJackPanel className="fixed inset-0 z-50 lg:left-auto lg:z-30 lg:w-[400px] lg:border-l" />
      )}
    </>
  );
}

export default function RegulationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const { addToHistory } = useViewHistory();
  const { linkedDocuments } = useProjects();

  // TanStack Query hooks
  const { data: documentData, isLoading: isLoadingDocument } = useDocument(id || "");
  const {
    data: summaryData,
    isLoading: isLoadingSummary,
    isError: isSummaryQueryError,
    error: summaryQueryError,
  } = useSummary(id || "");
  const {
    mutate: writeSummary,
    isPending: isWritingSummary,
    error: writeError,
    reset: resetWriteSummary,
  } = useWriteDocumentSummary(id);
  const isSummaryBusy = isLoadingSummary || isWritingSummary;
  const hasSummary = Boolean(summaryData?.summary);
  const summaryError = writeError ?? (isSummaryQueryError ? summaryQueryError : null);

  useEffect(() => {
    resetWriteSummary();
  }, [id, resetWriteSummary]);


  // AI Commentary state
  const [aiCommentary, setAiCommentary] = useState<AICommentary[]>([]);
  const [loadingCommentary, setLoadingCommentary] = useState(false);
  const [commentaryGenerated, setCommentaryGenerated] = useState(false);

  // Feedback state
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<"like" | "dislike">("like");
  const [feedbackText, setFeedbackText] = useState("");
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  
  // Tab and search state
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') || 'original';
  });
  
  // Document search state - initialize from URL param if coming from search
  const [searchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [readerListQuery, setReaderListQuery] = useState("");
  const [readerList, setReaderList] = useState<Array<{ id: string; title: string; section: string }>>([]);
  const [readerListCount, setReaderListCount] = useState(0);
  const [readerListLoading, setReaderListLoading] = useState(false);

  // Sync search query when navigating with URL param
  useEffect(() => {
    const urlSearch = searchParams.get('search');
    if (urlSearch && searchQuery !== urlSearch) {
      setSearchQuery(urlSearch);
    }
  }, [searchParams]);

  // Reset search when switching tabs
  const [prevTab, setPrevTab] = useState(activeTab);
  useEffect(() => {
    if (prevTab !== activeTab) {
      setSearchQuery("");
      setCurrentMatchIndex(0);
      setMatchCount(0);
      setPrevTab(activeTab);
    }
  }, [activeTab, prevTab]);

  // Save to project state
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveTarget, setSaveTarget] = useState<SaveTarget | null>(null);
  
  // Highlighting state
  const [selectedText, setSelectedText] = useState("");
  const [textToHighlight, setTextToHighlight] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  
  // Check if document is saved to any project
  const isDocumentSavedToProject = id ? linkedDocuments.some(doc => doc.docId === id) : false;

  // Track document view when document loads successfully
  useEffect(() => {
    if (documentData && id) {
      const content = documentData.raw_data || documentData;
      // raw_data.source is authoritative — see DocumentViewerPanel.tsx for
      // why the top-level `source` field can't be trusted alone.
      const sourceName: string = content.source || documentData.source || 'Unknown';
      const sourceId: string | undefined = content.source_id || documentData.source_id;

      const historyItem = {
        id,
        title: content.title || content.section_number || documentData.title || 'Untitled Document',
        sourceName,
        sourceId,
        section_number: documentData.section_number || content.section_number,
        department: content.department,
        bureau: documentData.bureau || content.bureau,
        chapter: content.chapter,
        legislativeCycle: content.legislative_cycle || undefined,
        isRepealed: content.is_repealed === true || undefined
      };
      addToHistory(historyItem);
    }
  }, [documentData, id, addToHistory]);

  // Transform TanStack Query data to legacy format
  const transformedRegulation = useMemo(() => {
    if (!documentData) return null;

    const content = documentData.raw_data || documentData;
    console.log('[RegulationDetailsPage] useMemo: Transforming document to regulation:', JSON.stringify(content, null, 2));

    const fiscal = isFiscalAnalysisDocument(content) || isFiscalAnalysisDocument(documentData);
    const viewerChrome = fiscal
      ? fiscalViewerChrome({ ...content, content: content.content || documentData.content })
      : isAgOpinionDocument(content)
        ? agOpinionViewerChrome(content)
        : billViewerChrome(content);

    return {
      id: content._id || documentData.id || id,
      title: viewerChrome?.title || content.title || content.section_number || 'Untitled Regulation',
      regulationId: content.section_number || content._id || documentData.id || id,
      department: documentData.source || content.source || 'Unknown Department',
      division:
        viewerChrome?.division ||
        content.act_info?.act_description ||
        [content.article_name, content.article_title].filter(Boolean).join(' - ') ||
        'Regulatory Affairs',
      filed: content.scraped_at ? formatLocalDate(content.scraped_at) : 'N/A',
      effective: content.is_active ? 'Active' : 'N/A',
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      sourceId: documentData.source_id || content.source_id,
      sourceName: documentData.source || content.source,
      description: content.content ? content.content.substring(0, 200) + '...' : 'Regulatory content',
      // The same original link as the reader: stored address first, opened in a
      // new tab (PIP-896).
      sourceUrl: documentOriginalUrl(viewerChrome?.sourceUrl, content, documentData),
      bureau: documentData.bureau,
      section_number: fiscal
        ? ''
        : documentData.section_number || content.section_number || String(content.section_id || ''),
      last_updated: viewerChrome?.analysisDate
        || (content.scraped_at ? formatLocalDate(content.scraped_at) : documentData.last_updated),
      effective_status: documentData.effective_status,
      content: documentData.content,
      source: documentData.source,
      metadata: {
        title: viewerChrome?.title || content.title || content.section_number || 'Untitled Regulation',
        department: documentData.source || content.source || 'Unknown Department',
        bureau: documentData.bureau,
        section_number: fiscal ? '' : documentData.section_number,
        last_updated: viewerChrome?.analysisDate
          || (content.scraped_at ? formatLocalDate(content.scraped_at) : documentData.last_updated),
        effective_status: documentData.effective_status,
        source_url: documentOriginalUrl(viewerChrome?.sourceUrl, content, documentData),
      }
    };
  }, [documentData, id]);

  const finalRegulation = transformedRegulation;
  const isLoadingRegulationFinal = isLoadingDocument;

  useEffect(() => {
    const sourceId = documentData?.source_id;
    if (!sourceId) {
      setReaderList([]);
      setReaderListCount(0);
      return;
    }

    let cancelled = false;
    const timeout = window.setTimeout(async () => {
      setReaderListLoading(true);
      try {
        const response = readerListQuery.trim()
          ? await api.searchSourceDocuments(sourceId, readerListQuery.trim(), 1, 10)
          : await api.getSourceDocuments(sourceId, 1, 10);
        if (cancelled) return;
        const rows = (response.documents || []).map((document: any) => {
          const content = document.content || {};
          const id = content._id || document.id;
          const section = content.section_number || content.start || content._id || document.id;
          return {
            id: String(id),
            section: String(section || ""),
            title: content.title || (section ? `Section ${section}` : document.title) || "Untitled rule",
          };
        }).filter((row: { id: string }) => row.id);
        setReaderList(rows);
        setReaderListCount(response.total_count || rows.length);
      } catch (error) {
        if (!cancelled) {
          console.error("Error loading related regulations:", error);
          setReaderList([]);
          setReaderListCount(0);
        }
      } finally {
        if (!cancelled) setReaderListLoading(false);
      }
    }, readerListQuery.trim() ? 250 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [documentData?.source_id, readerListQuery]);


  const formattedDocument = useMemo(() => {
    if (!documentData) return null;

    console.log('[RegulationDetailsPage] useMemo: Formatting document for display');

    try {
      if (documentData.raw_data) {
        return formatDocumentBySource({ ...documentData.raw_data, ...documentData });
      } else {
        return formatDocumentBySource(documentData);
      }
    } catch (error) {
      console.error('[RegulationDetailsPage] useMemo: Error formatting document:', error);
      return {
        id: documentData?.id || 'unknown',
        source: documentData?.source || 'Unknown Source',
        content: documentData?.content || 'No content available',
        raw_data: documentData || {},
        metadata: {
          title: documentData?.title || 'Untitled Document',
          article_name: undefined,
          article_title: undefined,
          source_url: documentData?.source_url,
          section_number: documentData?.section_number || documentData?.raw_data?.section_number,
          rule_start: documentData?.raw_data?.start || documentData?.start,
          rule_end: documentData?.raw_data?.end || documentData?.end,
        }
      };
    }
  }, [documentData]);

  // A Compiled Laws section can step to its neighbours and open its chapter
  // (PIP-1562). The page's way back (from a chat or the history) is kept.
  const mclSection = mclNavigationSection(formattedDocument);
  const openMclSection = useCallback(
    (section: MclSectionRef) => {
      const kept = new URLSearchParams();
      for (const key of ['from', 'conversation']) {
        const value = searchParams.get(key);
        if (value) kept.set(key, value);
      }
      const query = kept.toString();
      // The layout scrolls an inner container, not the window; the new
      // section starts at its top.
      scrollContainerOf(pageRef.current)?.scrollTo({ top: 0 });
      navigate(`/regulation/${section.doc_id}${query ? `?${query}` : ''}`);
    },
    [navigate, searchParams]
  );

  const handleGenerateSummary = () => {
    if (!id) return;
    writeSummary({ targetDocId: id, force: hasSummary });
  };

  const generateAICommentary = async () => {
    if (!finalRegulation) return;
    
    setLoadingCommentary(true);
    try {
      // Simulate API call - replace with actual implementation
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const mockCommentary: AICommentary[] = [
        {
          id: "1",
          expert: "Legal Expert",
          type: "Legal Analysis",
          date: "2024-01-15",
          content: "This regulation establishes clear guidelines for compliance and provides a framework for enforcement. The language is precise and leaves little room for misinterpretation."
        },
        {
          id: "2", 
          expert: "Industry Specialist",
          type: "Industry Impact",
          date: "2024-01-15",
          content: "From an industry perspective, this regulation will require significant operational changes. Companies should begin preparing compliance strategies immediately."
        }
      ];
      
      setAiCommentary(mockCommentary);
      setCommentaryGenerated(true);
    } catch (error) {
      console.error("Error generating commentary:", error);
    } finally {
      setLoadingCommentary(false);
    }
  };

  const handleFeedback = (type: "like" | "dislike") => {
    setFeedbackType(type);
    setFeedbackOpen(true);
    
    if (type === "like") {
      setLiked(!liked);
      setDisliked(false);
    } else {
      setDisliked(!disliked);
      setLiked(false);
    }
  };

  // Handle text selection for highlighting
  const handleTextSelection = useCallback(() => {
    if (activeTab !== "original") return;
    
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    // Text selected in the Ask JACK panel is not part of the document.
    const inPage = pageRef.current?.contains(selection?.anchorNode ?? null);
    
    if (inPage && text && text.length > 0) {
      const range = selection?.getRangeAt(0);
      const rect = range?.getBoundingClientRect();
      
      if (rect) {
        setSelectedText(text);
        setSelectionPosition({
          x: rect.left + rect.width / 2,
          y: rect.top - 10,
        });
      }
    } else {
      setSelectedText("");
      setSelectionPosition(null);
    }
  }, [activeTab]);

  // Clear selection when clicking outside
  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-selection-tooltip]')) return;
    
    setTimeout(() => {
      const selection = window.getSelection();
      if (!selection?.toString().trim()) {
        setSelectedText("");
        setSelectionPosition(null);
      }
    }, 100);
  }, []);

  useEffect(() => {
    document.addEventListener('mouseup', handleTextSelection);
    document.addEventListener('mousedown', handleClickOutside);
    
    return () => {
      document.removeEventListener('mouseup', handleTextSelection);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [handleTextSelection, handleClickOutside]);

  const handleHighlightClick = () => {
    setTextToHighlight(selectedText);
    setIsHighlightDrawerOpen(true);
  };

  const handleDismissTooltip = () => {
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
  };

  useAskJackPage("library_doc", id && finalRegulation ? libraryDocPage(id, finalRegulation.title) : null);

  const documentSourceType: 'mcl' | 'mac' =
    finalRegulation?.sourceName?.toLowerCase().includes('administrative') ||
    finalRegulation?.sourceName === 'Michigan Administrative Code'
      ? 'mac'
      : 'mcl';

  const openSaveDialog = (target: SaveTarget) => {
    setSaveTarget(target);
    setSaveDialogOpen(true);
  };

  const handleSaveClick = () => {
    if (!id) return;
    openSaveDialog({
      kind: 'section',
      docId: id,
      title: finalRegulation?.title || 'Unknown Document',
      sourceType: documentSourceType,
      sectionNumber: finalRegulation?.section_number,
    });
  };

  const handleSaveChapterClick = async () => {
    const chapter = formattedDocument?.raw_data?.chapter;
    if (!chapter) return;
    const baseTarget: SaveTarget = {
      kind: 'chapter',
      chapter,
      title: `MCL Chapter ${chapter}`,
    };
    openSaveDialog(baseTarget);
    try {
      const result = await api.getFilteredDocuments(MCL_SOURCE_ID, {
        chapters: [chapter],
        page: 1,
        page_size: 1,
      });
      setSaveTarget((prev) =>
        prev?.kind === 'chapter' && prev.chapter === chapter
          ? { ...prev, sectionCount: result.total_count }
          : prev
      );
    } catch (error) {
      console.error('Error fetching chapter section count:', error);
    }
  };

  const handleSaveActClick = async () => {
    const chapter = formattedDocument?.raw_data?.chapter;
    const actName = formattedDocument?.raw_data?.act_info?.act_document;
    if (!chapter || !actName) return;
    const baseTarget: SaveTarget = {
      kind: 'act',
      chapter,
      actName,
      title: `${actName} (MCL Chapter ${chapter})`,
    };
    openSaveDialog(baseTarget);
    try {
      const result = await api.getFilteredDocuments(MCL_SOURCE_ID, {
        chapters: [chapter],
        statutes: [actName],
        page: 1,
        page_size: 1,
      });
      setSaveTarget((prev) =>
        prev?.kind === 'act' && prev.actName === actName
          ? { ...prev, sectionCount: result.total_count }
          : prev
      );
    } catch (error) {
      console.error('Error fetching act section count:', error);
    }
  };

  if (isLoadingRegulationFinal) {
  return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <div className="space-y-6">
          <div className="flex items-center gap-4">
              <Skeleton className="h-10 w-10" />
                <div className="space-y-2">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-4 w-32" />
                </div>
                  </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Skeleton className="h-96" />
              <Skeleton className="h-96" />
            </div>
          </div>
                        </div>
                      </div>
    );
  }

  if (!finalRegulation) {
    const searchParams = new URLSearchParams(window.location.search);
    const from = searchParams.get('from');
    const conversationId = searchParams.get('conversation');
    
    const handleBackClick = () => {
                if (from === 'chat' && conversationId) {
                  navigate(`/chat?conversation=${conversationId}`);
      } else if (from === 'history') {
        navigate('/history');
      } else if (from === 'library') {
        navigate('/library');
      } else {
        navigate('/library');
      }
    };
    
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground mb-4">Regulation Not Found</h1>
          <p className="text-muted-foreground mb-6">The regulation you're looking for doesn't exist or has been removed.</p>
          <Button onClick={handleBackClick}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
                      </div>
                    </div>
    );
  }

  return (
    <div ref={pageRef} className="flex h-full min-h-0 bg-background">
      {documentData?.source_id && (
        <aside className="hidden w-[300px] shrink-0 flex-col border-r border-border p-4 lg:flex">
          <div className="mb-3 flex min-w-0 items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => navigate("/library")}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              Library
            </button>
            <span className="text-muted-foreground">/</span>
            <span className="truncate font-medium">{finalRegulation?.bureau || finalRegulation?.department || finalRegulation?.sourceName}</span>
          </div>
          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={readerListQuery}
              onChange={(event) => setReaderListQuery(event.target.value)}
              placeholder={`Filter ${readerListCount || "rules"} rules`}
              className="h-9 rounded-[10px] bg-muted pl-9"
            />
          </div>
          <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
            {readerListLoading && readerList.length === 0 ? (
              Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-14 w-full rounded-lg" />)
            ) : readerList.length > 0 ? (
              readerList.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => navigate(`/regulation/${encodeURIComponent(row.id)}`)}
                  aria-current={row.id === id ? "page" : undefined}
                  className={`w-full rounded-xl px-3 py-2 text-left transition-colors ${row.id === id ? "bg-accent text-accent-foreground" : "hover:bg-muted/70"}`}
                >
                  <span className="block font-mono text-xs text-primary">{row.section}</span>
                  <span className="mt-0.5 block text-sm leading-5">{row.title}</span>
                </button>
              ))
            ) : (
              <p className="px-3 py-4 text-sm text-muted-foreground">No related regulations found.</p>
            )}
          </div>
        </aside>
      )}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-none flex-col overflow-hidden px-6 py-5 md:px-8">
        {/* Header */}
        <div className="mb-4 shrink-0">
          <div className="flex items-center justify-between gap-4 mb-4">
            {/* Left: Back button (icon only) */}
            <Button 
              variant="outline"
              size="sm"
              onClick={() => {
                const searchParams = new URLSearchParams(window.location.search);
                const from = searchParams.get('from');
                const conversationId = searchParams.get('conversation');
                
                if (from === 'chat' && conversationId) {
                  navigate(`/chat?conversation=${conversationId}`);
                } else if (from === 'history') {
                  navigate('/history');
                } else if (from === 'library') {
                  navigate('/library');
                } else {
                  navigate(-1);
                }
              }}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            {/* Center: Title and subtitle */}
            <div className="flex-1 text-center space-y-1">
              {isLoadingRegulationFinal ? (
                <div className="space-y-2">
                  <Skeleton className="h-6 w-48 mx-auto" />
                  <Skeleton className="h-4 w-32 mx-auto" />
                </div>
              ) : finalRegulation ? (
                <>
                  <h1 className="text-2xl font-semibold">
                    {(finalRegulation as any).title || finalRegulation.title || 'Untitled Document'}
                  </h1>
                  <div className="flex items-center justify-center gap-2 flex-wrap text-xs text-muted-foreground">
                    {(finalRegulation as any).section_number && (
                      <>
                        <span>Section {(finalRegulation as any).section_number}</span>
                        <span>•</span>
                      </>
                    )}
                    <span>{(finalRegulation as any).division || 'Regulatory Affairs'}</span>
                    {(finalRegulation as any).last_updated && (
                      <>
                        <span>•</span>
                        <span>
                          {isFiscalAnalysisDocument(formattedDocument || finalRegulation)
                            ? (finalRegulation as any).last_updated
                            : `Last Updated: ${(finalRegulation as any).last_updated}`}
                        </span>
                      </>
                    )}
                    {(finalRegulation as any).sourceUrl && (
                      <>
                        <span>•</span>
                        <a 
                          href={(finalRegulation as any).sourceUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-shakespeare-600 hover:text-shakespeare-700 flex items-center gap-1 hover:underline"
                        >
                          {isFiscalAnalysisDocument(formattedDocument || finalRegulation)
                            ? 'Official PDF'
                            : 'Original source'}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-red-600">Regulation not found</div>
              )}
            </div>

            {/* Right: Ask JACK and Save buttons */}
            <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
              <AskJackButton />
              {documentSourceType === 'mcl' && (
                formattedDocument?.raw_data?.chapter ||
                formattedDocument?.raw_data?.act_info?.act_document
              ) ? (
                <div className="flex items-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSaveClick}
                    className="flex items-center gap-2 rounded-r-none border-r-0"
                  >
                    {isDocumentSavedToProject ? (
                      <>
                        <BookmarkCheck className="h-4 w-4" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-4 w-4" />
                        Save
                      </>
                    )}
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-l-none px-2"
                        aria-label="More save options"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={handleSaveClick}>
                        Save this section
                      </DropdownMenuItem>
                      {formattedDocument?.raw_data?.act_info?.act_document && (
                        <DropdownMenuItem onClick={handleSaveActClick}>
                          Save entire Public Act — {formattedDocument.raw_data.act_info.act_document}
                        </DropdownMenuItem>
                      )}
                      {formattedDocument?.raw_data?.chapter && (
                        <DropdownMenuItem onClick={handleSaveChapterClick}>
                          Save entire Chapter {formattedDocument.raw_data.chapter}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSaveClick}
                  className="flex items-center gap-2"
                >
                  {isDocumentSavedToProject ? (
                    <>
                      <BookmarkCheck className="h-4 w-4" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" />
                      Save
                    </>
                  )}
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => {
                  const message = `I have a question about this regulation: ${finalRegulation?.title || "this rule"}`;
                  navigate(`/chat?message=${encodeURIComponent(message)}&doc_id=${encodeURIComponent(id || "")}&from=regulation`);
                }}
                className="h-9 rounded-[10px]"
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Ask about this rule
              </Button>
            </div>
          </div>
                    </div>
                    
        {/* Main Content */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border bg-background">
          {/* Search Bar - Works across all tabs */}
          <div className="sticky top-0 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 py-4 px-6 border-b border-border">
              <DocumentSearch
                searchQuery={searchQuery}
                onSearchChange={(query) => {
                  setSearchQuery(query);
                  setCurrentMatchIndex(0);
                }}
                matchCount={matchCount}
                currentMatch={currentMatchIndex}
                onPrevious={() => {
                  setCurrentMatchIndex((prev) => 
                    prev > 0 ? prev - 1 : matchCount - 1
                  );
                }}
                onNext={() => {
                  setCurrentMatchIndex((prev) => 
                    prev < matchCount - 1 ? prev + 1 : 0
                  );
                }}
                onClear={() => {
                  setSearchQuery("");
                  setCurrentMatchIndex(0);
                  setMatchCount(0);
                }}
              />
            </div>
          
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <RegulationTabs
              tabs={[
                {
                  value: 'original',
                  label: 'Original',
                  content: (
                    <MclSectionFrame
                      sectionNumber={mclSection}
                      docId={id}
                      onOpenSection={openMclSection}
                      barClassName="mx-auto w-full max-w-[1000px]"
                    >
                    {/* Outside HighlightedContent: a saved highlight is placed on the first
                        match of its text there, and must never land on this notice (PIP-1641). */}
                    {!isLoadingRegulationFinal && formattedDocument && (
                      <div className="mx-auto w-full max-w-[1000px]">
                        <NonCurrentDocumentBanner document={formattedDocument} />
                      </div>
                    )}
                    <HighlightedContent 
                      documentId={id || ""}
                      onHighlightClick={(highlightId) => {
                        setEditingHighlightId(highlightId);
                        setIsHighlightDrawerOpen(true);
                      }}
                    >
                      <div className="w-full">
                        {isLoadingRegulationFinal ? (
                          <div className="space-y-3">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-3/4" />
                            <Skeleton className="h-4 w-5/6" />
                            <Skeleton className="h-4 w-4/5" />
                          </div>
                        ) : formattedDocument ? (
                          <div className="mx-auto w-full max-w-[720px]">
                            {isFiscalAnalysisDocument(formattedDocument) ? (
                              <FiscalAnalysisFormatter
                                content={formattedDocument.content}
                                title={formattedDocument.metadata?.title}
                                agency={formattedDocument.raw_data?.agency}
                                analysisStage={formattedDocument.raw_data?.analysis_stage}
                                analysisDate={formattedDocument.raw_data?.analysis_date}
                                bills={formattedDocument.raw_data?.bills}
                                publicActs={formattedDocument.raw_data?.public_acts}
                                fileUrl={formattedDocument.metadata?.source_url || formattedDocument.raw_data?.file_url}
                                pageCount={formattedDocument.raw_data?.page_count}
                                session={formattedDocument.raw_data?.session}
                                disclaimer={formattedDocument.raw_data?.disclaimer}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : isBillDocument(formattedDocument) ? (
                              <BillTextFormatter
                                content={formattedDocument.content}
                                title={formattedDocument.metadata?.title}
                                billLabel={formattedDocument.raw_data?.bill_label}
                                billTitle={formattedDocument.raw_data?.bill_title}
                                session={formattedDocument.raw_data?.legislative_cycle}
                                versionLabel={formattedDocument.raw_data?.version_label}
                                status={formattedDocument.raw_data?.status}
                                sponsor={formattedDocument.raw_data?.sponsor}
                                billTrackerUrl={formattedDocument.raw_data?.bill_tracker_url}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : isAgOpinionDocument(formattedDocument) ? (
                              <AgOpinionFormatter
                                content={formattedDocument.content}
                                title={formattedDocument.metadata?.title}
                                opinionLabel={formattedDocument.raw_data?.opinion_label}
                                year={formattedDocument.raw_data?.year}
                                mclSections={agOpinionMclSections(formattedDocument.raw_data)}
                                disclaimer={formattedDocument.raw_data?.disclaimer}
                                {...historicalAgFormatterFields(formattedDocument.raw_data)}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : formattedDocument.source === 'Michigan Administrative Code' ? (
                              <MACDocumentFormatter 
                                content={formattedDocument.content}
                                title={formattedDocument.metadata?.title}
                                ruleStart={formattedDocument.metadata?.rule_start || formattedDocument.raw_data?.start}
                                ruleEnd={formattedDocument.metadata?.rule_end || formattedDocument.raw_data?.end}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : formattedDocument.source?.toLowerCase().includes('mackinac website') ? (
                              <MackinacArticleFormatter
                                content={formattedDocument.content}
                                title={formattedDocument.metadata?.title}
                                authors={formattedDocument.metadata?.authors}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : formattedDocument.metadata?.article_name || formattedDocument.metadata?.article_title ? (
                              <ConstitutionDocumentFormatter
                                articleName={formattedDocument.metadata?.article_name}
                                articleTitle={formattedDocument.metadata?.article_title}
                                title={formattedDocument.metadata?.title}
                                content={formattedDocument.content}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : formattedDocument.source === 'Michigan Compiled Laws' || 
                               formattedDocument.raw_data?.chapter || 
                               formattedDocument.raw_data?.act_info ? (
                              <MCLDocumentFormatter 
                                content={formattedDocument.content}
                                title={formattedDocument.metadata?.title}
                                actDescription={formattedDocument.raw_data?.act_info?.act_description || formattedDocument.raw_data?.act_info?.description}
                                actDocument={formattedDocument.raw_data?.act_info?.act_document || formattedDocument.raw_data?.act_info?.act_number}
                                sectionNumber={formattedDocument.metadata?.section_number || formattedDocument.raw_data?.section_number}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : (
                              <ContentParser 
                                content={formattedDocument.content}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-8">
                            <div className="text-muted-foreground mb-4">
                              <div className="h-12 w-12 mx-auto mb-3 bg-muted rounded-lg flex items-center justify-center">
                                <div className="h-6 w-6 bg-muted-foreground rounded-sm"></div>
                              </div>
                              <p className="text-sm">No original documentation available for this regulation.</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </HighlightedContent>
                    </MclSectionFrame>
                  )
                },
              {
                value: 'summary',
                label: 'Summary',
                content: (
                  <div className="max-w-4xl mx-auto space-y-6 p-6">
                    <Card className="border-0 shadow-none p-0">
                      <CardHeader className="p-0 pb-3">
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                          <CardTitle className="text-lg">AI Summary</CardTitle>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleGenerateSummary}
                            disabled={isSummaryBusy}
                            className="flex items-center gap-2 w-full lg:w-auto"
                          >
                            {isSummaryBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <RefreshCw className="h-4 w-4" />
                            )}
                            {hasSummary ? "Regenerate" : "Generate"} Summary
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="p-0">
                        {isSummaryBusy ? (
                          <div className="space-y-3">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-3/4" />
                            <Skeleton className="h-4 w-5/6" />
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {summaryError && (
                              <p className="text-sm text-destructive">
                                {summaryErrorMessage(summaryError)}
                              </p>
                            )}
                            {hasSummary ? (
                              <div className="text-sm text-foreground">
                                <ContentParser
                                  content={summaryData!.summary}
                                  searchQuery={searchQuery}
                                  currentMatchIndex={currentMatchIndex}
                                  onMatchesFound={setMatchCount}
                                />
                              </div>
                            ) : !summaryError ? (
                              <div className="text-center py-8 text-muted-foreground">
                                <p>No summary generated yet.</p>
                                <p className="text-xs mt-1">Click "Generate Summary" to get an AI-powered summary.</p>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )
              },
              {
                value: 'commentary',
                label: 'Commentary',
                content: (
                  <div className="max-w-4xl mx-auto space-y-6 p-6">
                    <div className="flex justify-between items-center">
                      <h3 className="text-lg font-medium">Expert Commentary</h3>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={generateAICommentary}
                        disabled={loadingCommentary}
                        className="flex items-center gap-2"
                      >
                        {loadingCommentary ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                        {commentaryGenerated ? "Regenerate" : "Generate"} Commentary
                      </Button>
                    </div>
                    
                    {loadingCommentary ? (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-40" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-5/6" />
                        </div>
                      </div>
                    ) : aiCommentary.length > 0 ? (
                      <div className="space-y-6">
                        {aiCommentary.map((commentary) => (
                          <div key={commentary.id} className="border-l-4 border-shakespeare-200 pl-4">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-medium text-sm">{commentary.expert}</h4>
                              <span className="text-xs text-muted-foreground">•</span>
                              <span className="text-xs text-muted-foreground">{commentary.type}</span>
                              <span className="text-xs text-muted-foreground">•</span>
                              <span className="text-xs text-muted-foreground">{commentary.date}</span>
                            </div>
                            <div className="prose prose-sm max-w-none">
                          <ContentParser 
                            content={commentary.content}
                            searchQuery={searchQuery}
                            currentMatchIndex={currentMatchIndex}
                            onMatchesFound={setMatchCount}
                          />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <p>No commentary generated yet.</p>
                        <p className="text-xs mt-1">Click "Generate Commentary" to get expert analysis.</p>
                      </div>
                    )}
                  </div>
                )
              }
            ]}
            defaultValue={activeTab}
            onValueChange={setActiveTab}
          />
          </div>
        </div>
      </div>
      </main>

      {/* Feedback Dialog */}
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {feedbackType === "like" ? "👍 Tell us what you liked" : "👎 Tell us what could be better"}
            </DialogTitle>
          </DialogHeader>
          <Textarea
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder={
              feedbackType === "like" 
                ? "What did you find helpful about this commentary?" 
                : "What could be improved about this commentary?"
            }
            rows={4}
          />
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setFeedbackOpen(false)}>Cancel</Button>
            <Button onClick={() => {
              console.log("Feedback submitted:", { type: feedbackType, text: feedbackText });
              setFeedbackOpen(false);
              setFeedbackText("");
            }}>Submit Feedback</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save to Project Dialog */}
      {saveTarget && (
        <SaveToProjectDialog
          open={saveDialogOpen}
          onOpenChange={(open) => {
            setSaveDialogOpen(open);
            if (!open) setSaveTarget(null);
          }}
          target={saveTarget}
        />
      )}

      {/* Text Selection Tooltip */}
      {selectedText && selectionPosition && activeTab === "original" && (
        <div data-selection-tooltip>
          <TextSelectionTooltip
            selectedText={selectedText}
            position={selectionPosition}
            onHighlight={handleHighlightClick}
            onDismiss={handleDismissTooltip}
          />
        </div>
      )}

      {/* Highlight Drawer */}
      <HighlightDrawer
        open={isHighlightDrawerOpen}
        onOpenChange={(open) => {
          setIsHighlightDrawerOpen(open);
          if (!open) {
            setTextToHighlight("");
            setEditingHighlightId(null);
          }
        }}
        selectedText={textToHighlight}
        documentId={id || ""}
        editingHighlightId={editingHighlightId}
      />
    </div>
  );
}
