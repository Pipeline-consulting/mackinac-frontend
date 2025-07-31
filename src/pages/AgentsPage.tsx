
import { useState, useEffect } from "react";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Link } from "react-router-dom";
import { Search, Plus, Bot } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Textarea } from "../components/ui/textarea";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { UserAgent } from "../types";
import { toast } from "sonner";

export default function AgentsPage() {
  const [search, setSearch] = useState("");
  const [agents, setAgents] = useState<UserAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentDescription, setNewAgentDescription] = useState("");
  const [newAgentPrompt, setNewAgentPrompt] = useState("");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    fetchAgents();
  }, []);

  const fetchAgents = async () => {
    try {
      const { data, error } = await supabase
        .from('user_agents')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching agents:', error);
        toast.error('Failed to load agents');
      } else {
        setAgents(data || []);
      }
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast.error('Failed to load agents');
    } finally {
      setLoading(false);
    }
  };

  const createAgent = async () => {
    if (!newAgentName.trim() || !newAgentPrompt.trim()) {
      toast.error('Please fill in all required fields');
      return;
    }

    try {
      const { error } = await supabase
        .from('user_agents')
        .insert({
          user_id: user?.id,
          name: newAgentName,
          description: newAgentDescription,
          system_prompt: newAgentPrompt,
          status: 'Active'
        });

      if (error) {
        console.error('Error creating agent:', error);
        toast.error('Failed to create agent');
      } else {
        toast.success('Agent created successfully');
        setIsCreateDialogOpen(false);
        setNewAgentName("");
        setNewAgentDescription("");
        setNewAgentPrompt("");
        fetchAgents(); // Refresh the list
      }
    } catch (error) {
      console.error('Error creating agent:', error);
      toast.error('Failed to create agent');
    }
  };

  const filteredAgents = agents.filter(agent => 
    agent.name.toLowerCase().includes(search.toLowerCase())
  );
  
  return <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">AI Agents</h1>
        <div className="flex space-x-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search AI agents..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          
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
                  <label className="text-sm font-medium">System Prompt *</label>
                  <Textarea 
                    placeholder="Enter system instructions for the AI agent..." 
                    className="min-h-[120px]"
                    value={newAgentPrompt}
                    onChange={(e) => setNewAgentPrompt(e.target.value)}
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
        </div>
      </div>
      
      {loading ? (
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAgents.length === 0 ? (
            <div className="text-center py-12">
              <Bot className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No agents yet</h3>
              <p className="text-muted-foreground mb-4">Create your first AI agent to get started</p>
              <Button onClick={() => setIsCreateDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Create Your First Agent
              </Button>
            </div>
          ) : (
            filteredAgents.map(agent => (
              <Link to={`/agents/${agent.id}`} key={agent.id}>
                <div className="border rounded-lg p-5 transition-shadow bg-card my-[14px] hover:shadow-md">
                  <div className="flex items-start">
                    <div className="p-2 rounded bg-primary/10 text-primary mr-4">
                      <Bot className="h-5 w-5" />
                    </div>
                    
                    <div className="flex-1">
                      <div className="flex justify-between">
                        <h3 className="text-lg font-medium">{agent.name}</h3>
                        <StatusBadge status={agent.status as any} />
                      </div>
                      {agent.description && (
                        <p className="text-sm text-muted-foreground mt-1">{agent.description}</p>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </div>;
}
