import { useState, useEffect } from "react";
import { Input } from "../components/ui/input";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { SystemAgent } from "../types";
import { toast } from "sonner";
import { api } from "../lib/api";
import { formatLocalDate } from "../utils/dateUtils";

export default function AgentsPage() {
  const [search, setSearch] = useState("");
  const [systemAgents, setSystemAgents] = useState<SystemAgent[]>([]);
  const [loading, setLoading] = useState(true);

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

  /** Route to the correct detail page: Chat and Document agents use fixed paths. */
  const getAgentDetailPath = (agent: SystemAgent) => {
    const name = agent.name.toLowerCase();
    if (name.includes('chat')) return '/agents/chat-agent';
    if (name.includes('document')) return '/agents/document-agent';
    return `/agents/${agent.id}`;
  };
  
  const filteredAgents = systemAgents.filter(agent => 
    agent.name.toLowerCase().includes(search.toLowerCase()) ||
    (agent.description && agent.description.toLowerCase().includes(search.toLowerCase()))
  );
  
  return <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">AI Agents</h1>
        <div className="flex space-x-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search AI agents..." className="pl-9 bg-white" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          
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
              return (
                <Link to={getAgentDetailPath(agent)} key={agent.id}>
                  <div className="border rounded-lg p-5 transition-shadow bg-card my-[14px] hover:shadow-md">
                    <div className="flex items-start">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold mr-4 flex-shrink-0 bg-rose-100 text-rose-600">
                        {getAgentInitials(agent.name)}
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
