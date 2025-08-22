
import React, { useState, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MCLChapter, MCLAct, MCLStatute } from "@/types";
import { Calendar, FileText, Scale } from "lucide-react";

interface MCLHierarchyProps {
  chapters: MCLChapter[];
  searchQuery: string;
  loading?: boolean;
}

export function MCLHierarchy({ chapters, searchQuery, loading = false }: MCLHierarchyProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Get expanded state from URL parameters
  const getExpandedFromUrl = (paramName: string): string[] => {
    const param = searchParams.get(paramName);
    return param ? param.split(',').filter(Boolean) : [];
  };

  // Update URL parameters when expansion state changes
  const updateExpandedInUrl = (paramName: string, values: string[]) => {
    const newSearchParams = new URLSearchParams(searchParams);
    if (values.length > 0) {
      newSearchParams.set(paramName, values.join(','));
    } else {
      newSearchParams.delete(paramName);
    }
    setSearchParams(newSearchParams);
  };

  // Initialize expanded state from URL or use empty arrays
  const [expandedChapters, setExpandedChapters] = useState<string[]>(() => 
    searchQuery ? [] : getExpandedFromUrl('expanded_chapters')
  );
  const [expandedActs, setExpandedActs] = useState<string[]>(() => 
    searchQuery ? [] : getExpandedFromUrl('expanded_acts')
  );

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

  // Auto-expand results when searching, but don't persist to URL
  React.useEffect(() => {
    if (searchQuery.trim()) {
      const chaptersToExpand = filteredData.map(chapter => chapter.id);
      const actsToExpand = filteredData.flatMap(chapter => 
        chapter.acts.map(act => act.id)
      );
      setExpandedChapters(chaptersToExpand);
      setExpandedActs(actsToExpand);
    } else {
      // When search is cleared, return to URL-persisted state
      setExpandedChapters(getExpandedFromUrl('expanded_chapters'));
      setExpandedActs(getExpandedFromUrl('expanded_acts'));
    }
  }, [searchQuery, filteredData, searchParams]);

  const handleChapterToggle = (chapterId: string) => {
    if (searchQuery.trim()) {
      // During search, just update local state
      setExpandedChapters(prev => 
        prev.includes(chapterId) 
          ? prev.filter(id => id !== chapterId)
          : [...prev, chapterId]
      );
    } else {
      // When not searching, update both local state and URL
      const newExpanded = expandedChapters.includes(chapterId) 
        ? expandedChapters.filter(id => id !== chapterId)
        : [...expandedChapters, chapterId];
      
      setExpandedChapters(newExpanded);
      updateExpandedInUrl('expanded_chapters', newExpanded);
    }
  };

  const handleActToggle = (actId: string) => {
    if (searchQuery.trim()) {
      // During search, just update local state
      setExpandedActs(prev => 
        prev.includes(actId) 
          ? prev.filter(id => id !== actId)
          : [...prev, actId]
      );
    } else {
      // When not searching, update both local state and URL
      const newExpanded = expandedActs.includes(actId) 
        ? expandedActs.filter(id => id !== actId)
        : [...expandedActs, actId];
      
      setExpandedActs(newExpanded);
      updateExpandedInUrl('expanded_acts', newExpanded);
    }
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
          <CardHeader 
            className="p-3 cursor-pointer hover:bg-muted/50 transition-colors"
            onClick={() => handleChapterToggle(chapter.id)}
          >
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <CardTitle className="flex items-center gap-2">
                  <span className="font-semibold text-lg">
                    Chapter {chapter.number}: {chapter.title}
                  </span>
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
                  <div key={act.id} className="border-b text-sm">
                    <div 
                      className="cursor-pointer hover:bg-muted/30 transition-colors rounded p-2"
                      onClick={() => handleActToggle(act.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="text-sm font-medium">
                            Act {act.number} of {act.year}: {act.title}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">
                            {act.description}
                          </div>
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
                    </div>

                    {expandedActs.includes(act.id) && (
                      <div className="pt-0">
                        <div className="space-y-2">
                          {act.statutes.map((statute) => (
                            <Link
                              key={statute.id}
                              to={`/regulation/${statute.id}`}
                              className="block px-3 pt-3 ml-[30px] border-l border-muted hover:bg-muted/50 transition-colors"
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
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  );
}
