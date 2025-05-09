
import { useState } from "react";
import { mockSources } from "../data/mockData";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { 
  Search,
  Plus,
  Database,
  BookOpen,
  BarChart,
  Link2,
  Clock
} from "lucide-react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";

export default function SourcesPage() {
  const [search, setSearch] = useState("");

  const filteredSources = mockSources.filter(source => 
    source.title.toLowerCase().includes(search.toLowerCase())
  );
  
  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Sources</h1>
        <div className="flex space-x-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search sources..." 
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          
          <Dialog>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add Source
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>New Data Source Setup</DialogTitle>
              </DialogHeader>
              <div className="space-y-5 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Source Title</label>
                  <Input placeholder="Enter source title" />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Source URL</label>
                  <Input placeholder="https://" />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Update Frequency</label>
                  <Select>
                    <SelectTrigger>
                      <SelectValue placeholder="Every 15 minutes" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15min">Every 15 minutes</SelectItem>
                      <SelectItem value="30min">Every 30 minutes</SelectItem>
                      <SelectItem value="1hour">Every hour</SelectItem>
                      <SelectItem value="3hours">Every 3 hours</SelectItem>
                      <SelectItem value="6hours">Every 6 hours</SelectItem>
                      <SelectItem value="12hours">Every 12 hours</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <label className="text-sm font-medium">Data Structure Analysis</label>
                    <Button variant="ghost" size="sm" className="h-8 px-2 text-xs">
                      <span className="mr-1">↻</span> Reanalyze
                    </Button>
                  </div>
                  
                  <div className="border rounded-md">
                    <div className="p-3 border-b font-medium text-sm">Detected Fields</div>
                    <div className="divide-y">
                      <div className="flex justify-between items-center p-3">
                        <span>Title</span>
                        <span className="text-xs bg-gray-100 px-2 py-1 rounded">String</span>
                      </div>
                      <div className="flex justify-between items-center p-3">
                        <span>Date</span>
                        <span className="text-xs bg-gray-100 px-2 py-1 rounded">DateTime</span>
                      </div>
                      <div className="flex justify-between items-center p-3">
                        <span>Status</span>
                        <span className="text-xs bg-gray-100 px-2 py-1 rounded">Enum</span>
                      </div>
                      <div className="flex justify-between items-center p-3">
                        <span>Content</span>
                        <span className="text-xs bg-gray-100 px-2 py-1 rounded">Text</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline">Cancel</Button>
                <Button>Create Source</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
      
      <div className="space-y-4">
        {filteredSources.map(source => (
          <Link to={`/sources/${source.id}`} key={source.id}>
            <div className="border rounded-lg p-5 hover:shadow-md transition-shadow bg-card">
              <div className="flex items-start">
                <div className="p-2 rounded bg-primary/10 text-primary mr-4">
                  {getSourceIcon(source.title)}
                </div>
                
                <div className="flex-1">
                  <div className="flex justify-between">
                    <h3 className="text-lg font-medium">{source.title}</h3>
                    <StatusBadge status={source.status as any} />
                  </div>
                  <p className="text-muted-foreground mt-1">{source.description}</p>
                  
                  <div className="mt-4 flex items-center text-sm text-muted-foreground">
                    <Clock className="h-4 w-4 mr-1" />
                    <span>Last sync: {source.lastSync}</span>
                  </div>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function getSourceIcon(title: string) {
  if (title.includes("Database") || title.includes("Registry")) {
    return <Database className="h-5 w-5" />;
  } else if (title.includes("Court") || title.includes("Legal")) {
    return <BookOpen className="h-5 w-5" />;
  } else if (title.includes("Economic") || title.includes("Data")) {
    return <BarChart className="h-5 w-5" />;
  } else {
    return <Link2 className="h-5 w-5" />;
  }
}
