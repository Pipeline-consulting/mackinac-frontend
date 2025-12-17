import { useState } from 'react';
import { Plus, Lightbulb, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { IdeaCard } from '@/components/ideas/IdeaCard';
import { IdeaDetailDialog } from '@/components/ideas/IdeaDetailDialog';
import { SubmitIdeaDialog } from '@/components/ideas/SubmitIdeaDialog';
import { useIdeas, type Idea } from '@/hooks/useIdeas';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';

const STATUS_COLUMNS = [
  { key: 'under_review', label: 'Under Review' },
  { key: 'planned', label: 'Planned' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
] as const;

export default function IdeasPage() {
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);

  // Fetch all ideas sorted by votes for "All" tab
  const { data: allIdeas, isLoading: isLoadingAll } = useIdeas('all', 'most_voted', search);
  // Fetch user's ideas for "Mine" tab
  const { data: myIdeas, isLoading: isLoadingMine } = useIdeas('my_ideas', 'newest', search);

  const handleIdeaClick = (idea: Idea) => {
    setSelectedIdea(idea);
    setDetailDialogOpen(true);
  };

  // Group ideas by status for kanban view (excluding 'new' and 'declined')
  const groupedIdeas = STATUS_COLUMNS.reduce((acc, { key }) => {
    acc[key] = allIdeas?.filter(idea => idea.status === key) || [];
    return acc;
  }, {} as Record<string, Idea[]>);

  const renderIdeasList = (ideas: Idea[] | undefined, isLoading: boolean) => (
    <div className="space-y-3">
      {isLoading ? (
        <>
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </>
      ) : ideas?.length === 0 ? (
        <div className="text-center py-12">
          <Lightbulb className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
          <h3 className="font-medium mb-1">No feedback yet</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Be the first to share feedback!
          </p>
          <Button onClick={() => setSubmitDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Submit Feedback
          </Button>
        </div>
      ) : (
        ideas?.map((idea) => (
          <IdeaCard
            key={idea.id}
            idea={idea}
            searchQuery={search}
            onClick={() => handleIdeaClick(idea)}
          />
        ))
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden h-full">
      {/* Header */}
      <div className="p-6 pb-4 shrink-0">
        <div className="flex items-center justify-between">
          {/* Left - Title */}
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Lightbulb className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold">Feedback</h1>
              <p className="text-sm text-muted-foreground">
                Submit bugs and ideas
              </p>
            </div>
          </div>

          {/* Center - Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="mine">Mine</TabsTrigger>
              <TabsTrigger value="status">By Status</TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Right - Search and Button */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-[160px] pl-8 pr-8"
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
            <Button onClick={() => setSubmitDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-1" />
              Feedback
            </Button>
          </div>
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'all' && (
          <ScrollArea className="h-full">
            <div className="max-w-4xl mx-auto px-6 pb-6">
              {renderIdeasList(allIdeas, isLoadingAll)}
            </div>
          </ScrollArea>
        )}

        {activeTab === 'mine' && (
          <ScrollArea className="h-full">
            <div className="max-w-4xl mx-auto px-6 pb-6">
              {renderIdeasList(myIdeas, isLoadingMine)}
            </div>
          </ScrollArea>
        )}

        {activeTab === 'status' && (
          <div className="h-full overflow-x-auto px-6 pb-6">
            <div className="flex gap-4 h-full min-w-max">
              {STATUS_COLUMNS.map(({ key, label }) => (
                <div key={key} className="w-72 flex flex-col bg-muted/30 rounded-lg">
                  {/* Column Header */}
                  <div className="p-3 border-b border-border/50">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium text-sm">{label}</h3>
                      <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                        {isLoadingAll ? '...' : groupedIdeas[key]?.length || 0}
                      </span>
                    </div>
                  </div>

                  {/* Column Content */}
                  <ScrollArea className="flex-1 p-2">
                    <div className="space-y-2">
                      {isLoadingAll ? (
                        <>
                          <Skeleton className="h-24 w-full" />
                          <Skeleton className="h-24 w-full" />
                        </>
                      ) : groupedIdeas[key]?.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground text-sm">
                          No feedback
                        </div>
                      ) : (
                        groupedIdeas[key]?.map((idea) => (
                          <IdeaCard
                            key={idea.id}
                            idea={idea}
                            searchQuery={search}
                            onClick={() => handleIdeaClick(idea)}
                            compact
                          />
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </div>
              ))}
            </div>
          </div>
        )}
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
          if (!open) setSelectedIdea(null);
        }}
      />
    </div>
  );
}
