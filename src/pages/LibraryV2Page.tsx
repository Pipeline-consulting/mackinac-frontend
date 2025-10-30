import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, Filter, BookOpen } from "lucide-react";

export default function LibraryV2Page() {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-3 mb-2">
            <BookOpen className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Library v2</h1>
          </div>
          <p className="text-muted-foreground">
            Complete rebuild of the library with enhanced pagination and filtering
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        {/* Search and Filter Section - Placeholder */}
        <Card className="p-6 mb-6">
          <div className="flex gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search documents, regulations, and sources..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="outline" className="gap-2">
              <Filter className="h-4 w-4" />
              Filters
            </Button>
          </div>
        </Card>

        {/* Status Banner */}
        <Card className="p-8 mb-6 border-primary/20 bg-primary/5">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">Under Development</h2>
            <p className="text-muted-foreground">
              This is the new Library v2 interface. Pagination and advanced filtering will be added here.
            </p>
          </div>
        </Card>

        {/* Future Document Grid/List Section - Placeholder */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Documents</h3>
            <div className="text-sm text-muted-foreground">
              {/* Pagination info will go here */}
            </div>
          </div>

          {/* Skeleton loading cards as placeholder */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="p-4">
                <Skeleton className="h-6 w-3/4 mb-3" />
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-4 w-5/6" />
              </Card>
            ))}
          </div>

          {/* Pagination controls will go here */}
          <div className="flex justify-center pt-4">
            <p className="text-sm text-muted-foreground">Pagination controls will appear here</p>
          </div>
        </div>
      </div>
    </div>
  );
}
