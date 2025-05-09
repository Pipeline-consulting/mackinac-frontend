
export interface Regulation {
  id: string;
  title: string;
  regulationId: string;
  department: string;
  division: string;
  status: "Active" | "Pending" | "Under Review";
  description: string;
  filed: string;
  effective: string;
}

export interface Source {
  id: string;
  title: string;
  description: string;
  url: string;
  status: "Active" | "Inactive";
  lastSync: string;
  updateFrequency: string;
  type?: string; // Added optional type for compatibility
}

export interface LogEntry {
  timestamp: string;
  message: string;
  level: "INFO" | "WARN" | "ERROR";
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  status: "Active" | "Inactive";
  systemPrompt: string;
}

export interface ChatMessage {
  id: string;
  content: string;
  sender: "user" | "agent";
  timestamp: string;
}

export interface Timeline {
  stage: string;
  date: string;
  description: string;
}

export interface Commentary {
  expert: string;
  type: string;
  date: string;
  content: string;
}

export interface SourceReference {
  type: string;
  url: string;
}

export interface HistoryItem {
  id: string;
  title: string;
  lastUpdated: string;
  messageCount: number;
}
