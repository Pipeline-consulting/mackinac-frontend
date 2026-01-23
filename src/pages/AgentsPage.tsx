
import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Link } from "react-router-dom";
import { Search, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Textarea } from "../components/ui/textarea";
import { useAuth } from "../contexts/AuthContext";
import { SystemAgent } from "../types";
import { toast } from "sonner";
import { api } from "../lib/api";
import { formatLocalDate } from "../utils/dateUtils";

export default function AgentsPage() {
  const [search, setSearch] = useState("");
  const [systemAgents, setSystemAgents] = useState<SystemAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentDescription, setNewAgentDescription] = useState("");
  const [newAgentInstructions, setNewAgentInstructions] = useState("");
  const [newAgentSourceId, setNewAgentSourceId] = useState("");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const { user } = useAuth();
  const isSystemAdmin = user?.email === 'system_admin@mackinac.org' || user?.role === 'system_admin';

  useEffect(() => {
    fetchSystemAgents();
  }, []);

  const fetchSystemAgents = async () => {
    try {
      const agents = await api.getSystemAdminAgents();
      setSystemAgents(agents || []);
    } catch (error) {
      console.error('Error fetching system agents:', error);
      toast.error('Failed to load system agents');
    } finally {
      setLoading(false);
    }
  };

  const createAgent = async () => {
    if (!newAgentName.trim() || !newAgentInstructions.trim() || !newAgentSourceId.trim()) {
      toast.error('Please fill in all required fields');
      return;
    }

    try {
      await api.createAgent({
        user_id: 'system_admin',
        source_id: newAgentSourceId,
        name: newAgentName,
        instructions: newAgentInstructions,
        description: newAgentDescription
      });

      toast.success('Agent created successfully');
      setIsCreateDialogOpen(false);
      setNewAgentName("");
      setNewAgentDescription("");
      setNewAgentInstructions("");
      setNewAgentSourceId("");
      fetchSystemAgents(); // Refresh the list
    } catch (error) {
      console.error('Error creating agent:', error);
      toast.error('Failed to create agent');
    }
  };

  const getAgentInitials = (agentName: string) => {
    if (agentName.toLowerCase().includes('mackinac')) {
      return 'MAC';
    }
    // Default fallback - get first letter of each word
    return agentName
      .split(' ')
      .map(word => word.charAt(0))
      .join('')
      .substring(0, 3)
      .toUpperCase();
  };

  // Static agent definitions
  const chatAgent = {
    id: "chat-agent",
    name: "Chat Agent",
    description: "General-purpose conversational AI assistant for open-ended discussions and questions",
    date_created: "2024-01-01T00:00:00Z"
  };

  const documentAgent = {
    id: "document-agent",
    name: "Document Generation Agent",
    description: "AI assistant for creating professional documents from outlines and notes",
    date_created: "2024-01-01T00:00:00Z"
  };

  // Combine system agents with static agents
  const allAgents = [chatAgent, documentAgent, ...systemAgents];
  
  const filteredAgents = allAgents.filter(agent => 
    agent.name.toLowerCase().includes(search.toLowerCase()) ||
    agent.description.toLowerCase().includes(search.toLowerCase())
  );
  
  return <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">AI Agents</h1>
        <div className="flex space-x-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search AI agents..." className="pl-9 bg-white" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          
          {isSystemAdmin && (
            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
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
                  <label className="text-sm font-medium">Agent Name *</label>
                  <Input 
                    placeholder="Enter agent name" 
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Description</label>
                  <Input 
                    placeholder="Enter agent description" 
                    value={newAgentDescription}
                    onChange={(e) => setNewAgentDescription(e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Instructions *</label>
                  <Textarea 
                    placeholder="Enter instructions for the AI agent..." 
                    className="min-h-[120px]"
                    value={newAgentInstructions}
                    onChange={(e) => setNewAgentInstructions(e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Source ID *</label>
                  <Input 
                    placeholder="Enter source ID" 
                    value={newAgentSourceId}
                    onChange={(e) => setNewAgentSourceId(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button 
                  variant="outline" 
                  onClick={() => setIsCreateDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button onClick={createAgent}>Create Agent</Button>
              </div>
            </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {/* Agent Card Skeletons */}
          {[...Array(6)].map((_, index) => (
            <div key={index} className="border rounded-lg p-5 bg-card animate-pulse">
              <div className="flex items-start">
                {/* Avatar skeleton */}
                <div className="w-10 h-10 rounded-full bg-muted mr-4 flex-shrink-0"></div>
                
                <div className="flex-1 space-y-2">
                  {/* Title skeleton */}
                  <div className="h-5 bg-muted rounded w-1/3"></div>
                  {/* Description skeleton */}
                  <div className="h-4 bg-muted rounded w-2/3"></div>
                  <div className="h-4 bg-muted rounded w-1/2"></div>
                  {/* Date skeleton */}
                  <div className="h-3 bg-muted rounded w-1/4 mt-3"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAgents.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center text-lg font-semibold mx-auto mb-4">
                ?
              </div>
              <h3 className="text-lg font-medium mb-2">No agents found</h3>
              <p className="text-muted-foreground">Try adjusting your search criteria</p>
            </div>
          ) : (
            filteredAgents.map(agent => {
              // Special handling for static agent routes
              const linkPath = agent.id === "chat-agent" 
                ? "/agents/chat-agent" 
                : agent.id === "document-agent"
                  ? "/agents/document-agent"
                  : `/agents/${agent.id}`;
              
              const getAgentStyle = (agentId: string) => {
                if (agentId === "chat-agent") return "bg-primary text-primary-foreground";
                if (agentId === "document-agent") return "bg-emerald-100 text-emerald-600";
                return "bg-rose-100 text-rose-600";
              };

              const getAgentInitialsDisplay = (agentId: string, agentName: string) => {
                if (agentId === "chat-agent") return "CHT";
                if (agentId === "document-agent") return "DOC";
                return getAgentInitials(agentName);
              };
              
              return (
                <Link to={linkPath} key={agent.id}>
                  <div className="border rounded-lg p-5 transition-shadow bg-card my-[14px] hover:shadow-md">
                    <div className="flex items-start">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold mr-4 flex-shrink-0 ${getAgentStyle(agent.id)}`}>
                        {getAgentInitialsDisplay(agent.id, agent.name)}
                      </div>
                      
                      <div className="flex-1">
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <h3 className="text-lg font-medium">{agent.name}</h3>
                            <p className="text-sm text-muted-foreground mt-1">{agent.description}</p>
                            <p className="text-xs text-muted-foreground mt-2">
                              Created: {formatLocalDate(agent.date_created)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      )}
    </div>;
}
