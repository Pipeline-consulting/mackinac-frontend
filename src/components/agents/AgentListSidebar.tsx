import { useState } from "react";
import { Input } from "../ui/input";
import { Search } from "lucide-react";
import { SystemAgent } from "../../types";
import { formatLocalDate } from "../../utils/dateUtils";
import { useNewUI } from "@/hooks/useNewUI";

interface AgentListSidebarProps {
  agents: SystemAgent[];
  selectedAgentId: string | null;
  onSelectAgent: (agent: SystemAgent) => void;
  loading: boolean;
}

function getAgentInitials(agentName: string) {
  if (agentName.toLowerCase().includes('mackinac')) return 'MAC';
  return agentName
    .split(' ')
    .map(word => word.charAt(0))
    .join('')
    .substring(0, 3)
    .toUpperCase();
}

export function AgentListSidebar({ agents, selectedAgentId, onSelectAgent, loading }: AgentListSidebarProps) {
  const [search, setSearch] = useState("");
  const { enabled: newUI } = useNewUI();

  const filtered = agents.filter(agent =>
    agent.name.toLowerCase().includes(search.toLowerCase()) ||
    (agent.description && agent.description.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search agents..."
            className="pl-9"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
        {loading ? (
          [...Array(4)].map((_, i) => (
            <div key={i} className={newUI ? "animate-pulse rounded-xl p-3" : "rounded-lg p-3 animate-pulse"}>
              <div className="flex items-center gap-3">
                <div className={newUI ? "h-9 w-9 shrink-0 rounded-lg bg-muted" : "w-9 h-9 rounded-full bg-muted flex-shrink-0"} />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-muted rounded w-2/3" />
                  <div className="h-3 bg-muted rounded w-full" />
                </div>
              </div>
            </div>
          ))
        ) : filtered.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-sm">
            No agents found
          </div>
        ) : (
          filtered.map(agent => (
            <button
              key={agent.id}
              onClick={() => onSelectAgent(agent)}
              className={
                newUI
                  ? `w-full rounded-xl border border-transparent p-3 text-left transition-colors ${
                      agent.id === selectedAgentId ? "bg-accent" : "hover:bg-muted/70"
                    }`
                  : `w-full text-left rounded-lg p-3 transition-colors ${
                      agent.id === selectedAgentId
                        ? "bg-primary/10"
                        : "hover:bg-muted border border-transparent"
                    }`
              }
            >
              <div className="flex items-center gap-3">
                <div
                  className={
                    newUI
                      ? `flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${agent.id === selectedAgentId ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`
                      : "w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 bg-rose-100 text-rose-600"
                  }
                >
                  {getAgentInitials(agent.name)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-medium truncate">{agent.name}</h3>
                  <p className="text-xs text-muted-foreground truncate">{agent.description}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatLocalDate(agent.date_created)}
                  </p>
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
