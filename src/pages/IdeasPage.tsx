import { useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/PageHeader';
import { IdeaCard } from '@/components/ideas/IdeaCard';
import { IdeaDetailDialog } from '@/components/ideas/IdeaDetailDialog';
import { SubmitIdeaDialog } from '@/components/ideas/SubmitIdeaDialog';
import { useIdeas, type Idea, type FilterType } from '@/hooks/useIdeas';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const STATUS_FILTERS: { label: string; value: Idea['status'] | null; dot?: string }[] = [
  { label: 'All', value: null },
  { label: 'New', value: 'new', dot: 'bg-blue-500' },
  { label: 'Under Review', value: 'under_review', dot: 'bg-yellow-500' },
  { label: 'In Progress', value: 'in_progress', dot: 'bg-orange-500' },
  { label: 'Completed', value: 'completed', dot: 'bg-green-500' },
  { label: 'Declined', value: 'declined', dot: 'bg-red-500' },
];

export default function IdeasPage() {
  const [filter, setFilter] = useState<FilterType>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Idea['status'] | null>(null);
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);

  const { data: ideas, isLoading } = useIdeas(filter, 'most_voted', search);

  const filteredIdeas = statusFilter
    ? (ideas ?? []).filter((i) => i.status === statusFilter)
    : (ideas ?? []);
  const selectedIdea = selectedIdeaId
    ? (ideas ?? []).find((idea) => idea.id === selectedIdeaId) ?? null
    : null;

  useEffect(() => {
    if (detailDialogOpen && selectedIdeaId && !selectedIdea && !isLoading) {
      setDetailDialogOpen(false);
      setSelectedIdeaId(null);
    }
  }, [detailDialogOpen, selectedIdeaId, selectedIdea, isLoading]);

  const countByStatus = (status: Idea['status'] | null) =>
    status ? (ideas ?? []).filter((i) => i.status === status).length : (ideas ?? []).length;

  const handleIdeaClick = (idea: Idea) => {
    setSelectedIdeaId(idea.id);
    setDetailDialogOpen(true);
  };

  const TABS: { value: FilterType; label: string }[] = [
    { value: 'all', label: 'All Feedback' },
    { value: 'my_ideas', label: 'My Feedback' },
  ];

  return (
    <div className="flex-1 overflow-auto">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <PageHeader
          title="Feedback"
          actions={
            <Button onClick={() => setSubmitDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Submit
            </Button>
          }
        />

        <div className="flex gap-4 border-b mb-2">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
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
                <p className="text-sm text-muted-foreground">No feedback found.</p>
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
            {STATUS_FILTERS.map(({ label, value, dot }) => {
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

      <SubmitIdeaDialog
        open={submitDialogOpen}
        onOpenChange={setSubmitDialogOpen}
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
