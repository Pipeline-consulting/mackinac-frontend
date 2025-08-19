import React, { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MCLChapter, MCLAct, MCLStatute } from "@/types";
import { Calendar, FileText, Scale } from "lucide-react";

interface MCLHierarchyProps {
  chapters: MCLChapter[];
  searchQuery: string;
  onStatuteClick: (statute: MCLStatute) => void;
  loading?: boolean;
}

export function MCLHierarchy({ chapters, searchQuery, onStatuteClick, loading = false }: MCLHierarchyProps) {
  const [expandedChapters, setExpandedChapters] = useState<string[]>([]);
  const [expandedActs, setExpandedActs] = useState<string[]>([]);

  // Filter data based on search query
  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return chapters;

    const query = searchQuery.toLowerCase();
    return chapters.map(chapter => {
      // Filter acts within this chapter
      const filteredActs = chapter.acts.map(act => {
        // Filter statutes within this act
        const filteredStatutes = act.statutes.filter(statute =>
          statute.title.toLowerCase().includes(query) ||
          statute.number.toLowerCase().includes(query) ||
          statute.preview.toLowerCase().includes(query) ||
          statute.content.toLowerCase().includes(query)
        );

        // Include act if it matches or has matching statutes
        const actMatches = 
          act.title.toLowerCase().includes(query) ||
          act.number.toLowerCase().includes(query) ||
          act.description.toLowerCase().includes(query);

        return actMatches || filteredStatutes.length > 0 
          ? { ...act, statutes: filteredStatutes }
          : null;
      }).filter(Boolean) as MCLAct[];

      // Include chapter if it matches or has matching acts
      const chapterMatches = 
        chapter.title.toLowerCase().includes(query) ||
        chapter.number.toLowerCase().includes(query) ||
        chapter.description.toLowerCase().includes(query);

      return chapterMatches || filteredActs.length > 0 
        ? { ...chapter, acts: filteredActs }
        : null;
    }).filter(Boolean) as MCLChapter[];
  }, [chapters, searchQuery]);

  // Auto-expand results when searching
  React.useEffect(() => {
    if (searchQuery.trim()) {
      const chaptersToExpand = filteredData.map(chapter => chapter.id);
      const actsToExpand = filteredData.flatMap(chapter => 
        chapter.acts.map(act => act.id)
      );
      setExpandedChapters(chaptersToExpand);
      setExpandedActs(actsToExpand);
    }
  }, [searchQuery, filteredData]);

  const handleChapterToggle = (chapterId: string) => {
    setExpandedChapters(prev => 
      prev.includes(chapterId) 
        ? prev.filter(id => id !== chapterId)
        : [...prev, chapterId]
    );
  };

  const handleActToggle = (actId: string) => {
    setExpandedActs(prev => 
      prev.includes(actId) 
        ? prev.filter(id => id !== actId)
        : [...prev, actId]
    );
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mb-4" />
          <h3 className="text-lg font-semibold mb-2">Loading...</h3>
          <p className="text-muted-foreground text-center">
            Searching Michigan Compiled Laws...
          </p>
        </CardContent>
      </Card>
    );
  }

  if (filteredData.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12">
          <Scale className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No results found</h3>
          <p className="text-muted-foreground text-center">
            {searchQuery ? 
              'Try adjusting your search terms or browse by chapter' :
              'No MCL data available. Please try refreshing the page.'
            }
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {filteredData.map((chapter) => (
        <Card key={chapter.id}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <CardTitle className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleChapterToggle(chapter.id)}
                    className="p-0 h-auto font-semibold text-lg"
                  >
                    Chapter {chapter.number}: {chapter.title}
                  </Button>
                </CardTitle>
                <CardDescription className="mt-1">
                  {chapter.description}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Badge variant="secondary">
                  {chapter.acts.length} act{chapter.acts.length !== 1 ? 's' : ''}
                </Badge>
                <Badge variant="outline">
                  {chapter.totalStatutes} statute{chapter.totalStatutes !== 1 ? 's' : ''}
                </Badge>
              </div>
            </div>
          </CardHeader>

          {expandedChapters.includes(chapter.id) && (
            <CardContent>
              <div className="space-y-3">
                {chapter.acts.map((act) => (
                  <Card key={act.id} className="border-l-4 border-l-primary/20">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <CardTitle className="text-base">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleActToggle(act.id)}
                              className="p-0 h-auto font-medium text-base"
                            >
                              Act {act.number} of {act.year}: {act.title}
                            </Button>
                          </CardTitle>
                          <CardDescription className="text-sm mt-1">
                            {act.description}
                          </CardDescription>
                        </div>
                        <div className="flex gap-2">
                          <Badge variant="secondary" className="text-xs">
                            {act.statuteRange}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            {act.sectionCount} section{act.sectionCount !== 1 ? 's' : ''}
                          </Badge>
                        </div>
                      </div>
                    </CardHeader>

                    {expandedActs.includes(act.id) && (
                      <CardContent className="pt-0">
                        <div className="space-y-2 pl-4 border-l-2 border-l-muted">
                          {act.statutes.map((statute) => (
                            <div
                              key={statute.id}
                              className="p-3 rounded-md border hover:bg-muted/50 transition-colors cursor-pointer"
                              onClick={() => onStatuteClick(statute)}
                            >
                              <div className="flex items-start justify-between gap-4">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <FileText className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium text-sm">
                                      {statute.number}
                                    </span>
                                    <Badge variant="outline" className="text-xs">
                                      Statute
                                    </Badge>
                                  </div>
                                  <h4 className="font-medium text-sm mb-1">
                                    {statute.title}
                                  </h4>
                                  <p className="text-xs text-muted-foreground line-clamp-2">
                                    {statute.preview}
                                  </p>
                                </div>
                                <div className="flex items-center text-xs text-muted-foreground">
                                  <Calendar className="h-3 w-3 mr-1" />
                                  {new Date(statute.lastModified).toLocaleDateString()}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    )}
                  </Card>
                ))}
              </div>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  );
}