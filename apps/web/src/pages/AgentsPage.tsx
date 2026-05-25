import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { SystemAgent } from "../types";
import { toast } from "sonner";
import { api } from "../lib/api";
import { AgentListSidebar } from "../components/agents/AgentListSidebar";
import { DocumentAgentDetail } from "../components/agents/DocumentAgentDetail";
import { ChatAgentDetail } from "../components/agents/ChatAgentDetail";
import { SourceAgentDetail } from "../components/agents/SourceAgentDetail";
import { PageHeader } from "../components/PageHeader";

function getAgentType(agent: SystemAgent): 'document' | 'chat' | 'source' {
  const name = agent.name.toLowerCase();
  if (name.includes('document') && !agent.source_id) return 'document';
  if (name.includes('chat')) return 'chat';
  return 'source';
}

export default function AgentsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [agents, setAgents] = useState<SystemAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAgent, setSelectedAgent] = useState<SystemAgent | null>(null);

  useEffect(() => {
    const fetchAgents = async () => {
      try {
        const result = await api.getSystemAdminAgents();
        setAgents(result || []);
        // Select agent from URL param, or first agent
        if (result && result.length > 0) {
          const fromUrl = id ? result.find((a: SystemAgent) => a.id === id) : null;
          setSelectedAgent(fromUrl || result[0]);
        }
      } catch (error) {
        console.error('Error fetching agents:', error);
        toast.error('Failed to load agents');
      } finally {
        setLoading(false);
      }
    };
    fetchAgents();
  }, [id]);

  const handleSelectAgent = (agent: SystemAgent) => {
    setSelectedAgent(agent);
    navigate(`/agents/${agent.id}`, { replace: true });
  };

  return (
    <div className="h-full flex min-h-0">
      <div className="w-80 flex flex-col border-r shrink-0 h-full min-h-0">
        <div className="px-6 pt-6 pb-2 shrink-0">
          <PageHeader title="AI Agents" />
        </div>
        <AgentListSidebar
          agents={agents}
          selectedAgentId={selectedAgent?.id || null}
          onSelectAgent={handleSelectAgent}
          loading={loading}
        />
      </div>
      <div className="flex-1 px-6 pt-4 pb-0 overflow-hidden h-full flex flex-col">
        {selectedAgent ? (
          (() => {
            const type = getAgentType(selectedAgent);
            switch (type) {
              case 'document':
                return <DocumentAgentDetail key={selectedAgent.id} agent={selectedAgent} />;
              case 'chat':
                return <ChatAgentDetail key={selectedAgent.id} agent={selectedAgent} />;
              case 'source':
                return <SourceAgentDetail key={selectedAgent.id} agent={selectedAgent} />;
            }
          })()
        ) : !loading ? (
          <div className="flex items-center justify-center h-64 text-muted-foreground">
            <p>Select an agent to view details</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
