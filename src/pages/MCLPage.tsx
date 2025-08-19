import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MCLStatute } from "@/types";
import { mclData } from "@/data/mclData";
import { MCLHierarchy } from "@/components/mcl/MCLHierarchy";
import { StatuteModal } from "@/components/mcl/StatuteModal";
import { SearchBar } from "@/components/mcl/SearchBar";
import { MCLBreadcrumb } from "@/components/mcl/Breadcrumb";
import { Scale, BookOpen, Search, TreePine } from "lucide-react";

export default function MCLPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatute, setSelectedStatute] = useState<MCLStatute | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"hierarchy" | "flat">("hierarchy");

  const handleStatuteClick = (statute: MCLStatute) => {
    setSelectedStatute(statute);
    setIsModalOpen(true);
  };

  const totalStatutes = mclData.reduce((sum, chapter) => sum + chapter.totalStatutes, 0);
  const totalActs = mclData.reduce((sum, chapter) => sum + chapter.acts.length, 0);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Scale className="h-8 w-8 text-primary" />
            <div>
              <h1 className="text-3xl font-bold">Michigan Compiled Laws</h1>
              <p className="text-muted-foreground">
                Browse and search the complete collection of Michigan statutes
              </p>
            </div>
          </div>

          {/* Breadcrumb */}
          <MCLBreadcrumb />
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <BookOpen className="h-8 w-8 text-primary" />
              <div>
                <p className="text-sm text-muted-foreground">Chapters</p>
                <p className="text-2xl font-bold">{mclData.length}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <Scale className="h-8 w-8 text-accent" />
              <div>
                <p className="text-sm text-muted-foreground">Acts</p>
                <p className="text-2xl font-bold">{totalActs}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <TreePine className="h-8 w-8 text-secondary" />
              <div>
                <p className="text-sm text-muted-foreground">Statutes</p>
                <p className="text-2xl font-bold">{totalStatutes}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <Search className="h-8 w-8 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Search Results</p>
                <p className="text-2xl font-bold">
                  {searchQuery ? "Filtered" : "All"}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and View Controls */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
              <div className="flex-1 max-w-md">
                <SearchBar
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  placeholder="Search chapters, acts, or statutes..."
                />
              </div>
              <div className="flex gap-2">
                <Button
                  variant={viewMode === "hierarchy" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setViewMode("hierarchy")}
                  className="flex items-center gap-2"
                >
                  <TreePine className="h-4 w-4" />
                  Hierarchy
                </Button>
                <Button
                  variant={viewMode === "flat" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setViewMode("flat")}
                  className="flex items-center gap-2"
                >
                  <BookOpen className="h-4 w-4" />
                  Flat List
                </Button>
              </div>
            </div>
            
            {searchQuery && (
              <div className="mt-4 flex items-center gap-2">
                <Badge variant="secondary">
                  Searching for: "{searchQuery}"
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearchQuery("")}
                >
                  Clear
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Main Content */}
        <MCLHierarchy
          chapters={mclData}
          searchQuery={searchQuery}
          onStatuteClick={handleStatuteClick}
        />

        {/* Statute Modal */}
        <StatuteModal
          statute={selectedStatute}
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
        />
      </div>
    </div>
  );
}