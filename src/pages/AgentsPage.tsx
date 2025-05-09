
import { useState } from "react";
import { mockAgents } from "../data/mockData";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Link } from "react-router-dom";
import { Search, MessageSquare, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Textarea } from "../components/ui/textarea";

export default function AgentsPage() {
  const [search, setSearch] = useState("");
  
  const filteredAgents = mockAgents.filter(agent =>
    agent.name.toLowerCase().includes(search.toLowerCase()) ||
    agent.description.toLowerCase().includes(search.toLowerCase())
  );
  
  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">AI Agents</h1>
        <div className="flex space-x-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search AI agents..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          
          <Dialog>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add AI agent
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>Create New AI Agent</DialogTitle>
              </DialogHeader>
              <div className="space-y-5 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Agent Name</label>
                  <Input placeholder="Enter agent name" />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Description</label>
                  <Input placeholder="Enter a brief description" />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">System Prompt</label>
                  <Textarea 
                    placeholder="Enter system instructions for the AI agent..."
                    className="min-h-[120px]"
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Status</label>
                  <div className="flex space-x-3">
                    <Button variant="outline" className="flex-1 bg-primary/5">Active</Button>
                    <Button variant="outline" className="flex-1">Inactive</Button>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline">Cancel</Button>
                <Button>Create Agent</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
      
      <div className="space-y-4">
        {filteredAgents.map(agent => (
          <Link to={`/agents/${agent.id}`} key={agent.id}>
            <div className="border rounded-lg p-5 hover:shadow-md transition-shadow bg-card">
              <div className="flex items-start">
                <div className="p-2 rounded bg-primary/10 text-primary mr-4">
                  <MessageSquare className="h-5 w-5" />
                </div>
                
                <div className="flex-1">
                  <div className="flex justify-between">
                    <h3 className="text-lg font-medium">{agent.name}</h3>
                    <StatusBadge status={agent.status as any} />
                  </div>
                  <p className="text-muted-foreground mt-1">{agent.description}</p>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
