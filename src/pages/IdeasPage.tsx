import { useEffect, useState } from 'react';
import { Plus, Search, ThumbsUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/PageHeader';
import { IdeaCard } from '@/components/ideas/IdeaCard';
import { IdeaDetailDialog } from '@/components/ideas/IdeaDetailDialog';
import { SubmitIdeaDialog } from '@/components/ideas/SubmitIdeaDialog';
import { useIdeas, type Idea, type FilterType, type SortType } from '@/hooks/useIdeas';
import { IDEA_STATUS_FILTERS } from '@/constants/ideaStatus';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { countForStatus, filterByStatus } from '@/utils/feedbackFilters';

export default function IdeasPage() {
  const [filter, setFilter] = useState<FilterType>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Idea['status'] | null>(null);
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitKind, setSubmitKind] = useState<'feedback' | 'kudos'>('feedback');
  const [isRecording, setIsRecording] = useState(false);
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);

  // All Feedback ranks by votes; My Feedback and Kudos open on the latest item.
  const sort: SortType = filter === 'all' ? 'most_voted' : 'newest';
  const { data: ideas, isLoading } = useIdeas(filter, sort, search);
  // Kudos have no work status, so the status filters do not apply to them (PIP-394).
  const showStatusFilters = filter !== 'kudos';

  const filteredIdeas = filterByStatus(ideas ?? [], showStatusFilters ? statusFilter : null);
  const selectedIdea = selectedIdeaId
    ? (ideas ?? []).find((idea) => idea.id === selectedIdeaId) ?? null
    : null;

  useEffect(() => {
    if (detailDialogOpen && selectedIdeaId && !selectedIdea && !isLoading) {
      setDetailDialogOpen(false);
      setSelectedIdeaId(null);
    }
  }, [detailDialogOpen, selectedIdeaId, selectedIdea, isLoading]);

  const countByStatus = (status: Idea['status'] | null) => countForStatus(ideas ?? [], status);

  const openSubmit = (kind: 'feedback' | 'kudos') => {
    // The dialog is only hidden while it records the screen; switching kind
    // then would remount it and throw the recording away.
    if (submitDialogOpen) return;
    setSubmitKind(kind);
    setSubmitDialogOpen(true);
  };

  const handleIdeaClick = (idea: Idea) => {
    setSelectedIdeaId(idea.id);
    setDetailDialogOpen(true);
  };

  const TABS: { value: FilterType; label: string }[] = [
    { value: 'all', label: 'All Feedback' },
    { value: 'kudos', label: 'Kudos' },
    { value: 'my_ideas', label: 'My Feedback' },
  ];

  return (
    <div className="flex-1 overflow-auto">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <PageHeader
          title="Feedback"
          actions={
            <div className="flex flex-wrap justify-end gap-2">
              <span className="inline-flex" title={isRecording ? 'Stop the recording first' : undefined}>
                <Button
                  variant="outline"
                  disabled={submitDialogOpen}
                  className={submitDialogOpen ? 'pointer-events-none' : undefined}
                  onClick={() => openSubmit('kudos')}
                >
                  <ThumbsUp className="h-4 w-4 mr-2" />
                  Give Kudos
                </Button>
              </span>
              <span className="inline-flex" title={isRecording ? 'Stop the recording first' : undefined}>
                <Button
                  disabled={submitDialogOpen}
                  className={submitDialogOpen ? 'pointer-events-none' : undefined}
                  onClick={() => openSubmit('feedback')}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Submit
                </Button>
              </span>
            </div>
          }
        />

        <div className="flex gap-4 border-b mb-2">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => {
                setFilter(tab.value);
                // A status filter does not apply on Kudos. Clear it so All and
                // My Feedback do not silently keep it when the user comes back.
                if (tab.value === 'kudos') setStatusFilter(null);
              }}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                filter === tab.value
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex gap-6 items-start">
          {/* Ideas List */}
          <div className="flex-1 min-w-0">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : filteredIdeas.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-sm text-muted-foreground">
                  {filter === 'kudos' && !search ? 'No kudos yet. Share something that went well.' : 'No feedback found.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredIdeas.map((idea) => (
                  <IdeaCard
                    key={idea.id}
                    idea={idea}
                    searchQuery={search}
                    onClick={() => handleIdeaClick(idea)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Status Filter Sidebar */}
          <div className="w-56 shrink-0 space-y-1 pt-0.5">
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-8"
              />
              {search && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 h-7 w-7"
                  onClick={() => setSearch('')}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            {showStatusFilters && IDEA_STATUS_FILTERS.map(({ label, value, dot }) => {
              const count = countByStatus(value);
              const active = statusFilter === value;
              return (
                <button
                  key={label}
                  onClick={() => setStatusFilter(value)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-1.5 rounded-md text-sm transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground font-medium'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2">
                    {dot && <span className={cn('h-2 w-2 rounded-full shrink-0', dot)} />}
                    {label}
                  </span>
                  <span className={cn('text-xs tabular-nums', active ? 'opacity-80' : 'opacity-60')}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Keyed by kind, so a draft never moves between Submit and Give Kudos. */}
      <SubmitIdeaDialog
        key={submitKind}
        open={submitDialogOpen}
        onOpenChange={setSubmitDialogOpen}
        kind={submitKind}
        onRecordingChange={setIsRecording}
      />

      <IdeaDetailDialog
        idea={selectedIdea}
        open={detailDialogOpen}
        onOpenChange={(open) => {
          setDetailDialogOpen(open);
          if (!open) setSelectedIdeaId(null);
        }}
      />
    </div>
  );
}
