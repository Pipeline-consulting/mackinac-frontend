import { useParams } from "react-router-dom";
import { mockSources, mockLogs } from "../data/mockData";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Search } from "lucide-react";

const agents = [
  {
    id: "1",
    name: "Rules Agent Version 1",
    status: "Active",
  },
  {
    id: "2",
    name: "Rules Agent Version 2",
    status: "Inactive",
  }
];

export default function SourceDetailsPage() {
  const { id } = useParams<{ id: string }>();
  
  // Find source by id
  const source = mockSources.find(s => s.id === id);
  
  if (!source) {
    return <div className="p-6">Source not found</div>;
  }

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">{source.title}</h1>
        <Button>Save Changes</Button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="border rounded-lg bg-card p-5 h-fit">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-medium">Source Details</h2>
            <StatusBadge status={source.status as any} />
          </div>
          
          <div className="space-y-4">
            <div>
              <label className="text-sm text-muted-foreground">URL</label>
              <div className="mt-1 truncate" title={source.url}>{source.url}</div>
            </div>
            
            <div>
              <label className="text-sm text-muted-foreground">Update Frequency</label>
              <div className="mt-1">{source.updateFrequency}</div>
            </div>
            
            <div>
              <label className="text-sm text-muted-foreground">Last Sync</label>
              <div className="mt-1">2025-05-08 15:30:00</div>
            </div>
          </div>
          
          <div className="mt-6">
            <h3 className="text-md font-medium mb-3">Connected AI Agents</h3>
            <Select defaultValue="1">
              <SelectTrigger>
                <SelectValue placeholder="Select AI agent" />
              </SelectTrigger>
              <SelectContent>
                {agents.map(agent => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        
        <div className="border rounded-lg bg-card col-span-2">
          <div className="flex justify-between items-center p-5 border-b">
            <h2 className="text-lg font-medium">Activity Logs</h2>
            <div className="flex space-x-2">
              <Search className="h-5 w-5" />
              <span className="text-sm">Filter</span>
            </div>
          </div>
          
          <div className="p-0">
            {mockLogs.map((log, index) => (
              <div key={index} className="border-b last:border-0 p-3 hover:bg-muted/30">
                <div className="flex justify-between items-center">
                  <span className={`text-xs font-medium log-${log.level.toLowerCase()} truncate max-w-[70%]`}>
                    [{log.timestamp}] {log.message}
                  </span>
                  <span className="text-xs bg-mine-shaft-100 px-2 py-0.5 rounded">{log.level}</span>
                </div>
              </div>
            ))}
            <div className="p-3 text-center">
              <Button variant="outline" className="w-full">Load More</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
