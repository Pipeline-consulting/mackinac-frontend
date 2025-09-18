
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

// API Source type (from the API endpoint)
export interface APISource {
  id: string;
  name: string;
  url: string;
  description: string;
}

export interface SourcesResponse {
  sources: APISource[];
}

// Chat API types
export interface ChatRequest {
  user_id: string;
  query: string;
  conversation_id: string;
  source_id: string;
}

export interface ChatResponse {
  response: string;
  conversation_id: string;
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

// System Agent type (from the API endpoint)
export interface SystemAgent {
  id: string;
  user_id: string;
  source_id: string;
  name: string;
  instructions: string;
  description: string;
  date_created: string;
  date_updated: string;
}

export interface SystemAgentsResponse {
  agents: SystemAgent[];
}

export interface CommentaryAgent {
  id: string;
  name: string;
  description: string;
  instructions: string;
  source_id: string;
  date_created: string;
  date_updated: string;
}

export interface CommentaryAgentsResponse {
  agents: CommentaryAgent[];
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

// User-specific agent types
export interface UserAgent {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  status: "Active" | "Inactive";
  system_prompt: string;
  training_data?: string;
  is_public: boolean;
  based_on_agent_id?: string;
  created_at: string;
  updated_at: string;
}

export interface AgentConversation {
  id: string;
  user_id: string;
  agent_id: string;
  regulation_id?: string;
  title: string;
  last_message_at: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface AgentMessage {
  id: string;
  conversation_id: string;
  content: string;
  sender: "user" | "agent";
  metadata?: Record<string, any>;
  created_at: string;
}

export interface AgentKnowledge {
  id: string;
  user_agent_id: string;
  title: string;
  content: string;
  content_type: "text" | "markdown" | "json";
  source_url?: string;
  regulation_ids?: string[];
  tags?: string[];
  created_at: string;
  updated_at: string;
}

export interface AgentSettings {
  id: string;
  user_id: string;
  agent_id: string;
  settings: Record<string, any>;
  created_at: string;
  updated_at: string;
}

// Enhanced QATest interface for version control
export interface QATest {
  id: string;
  question: string;
  actualAnswer: string;
  expectedAnswer: string;
  feedbackResponse?: string;
  lastUpdated?: Date;
  status?: 'matching' | 'different' | 'pending';
  versionUsed?: number;
  systemPromptVersion?: string;
}

// Prompt Template types
export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  instructions: string;
  is_active: boolean;
  date_created: string;
  date_updated: string;
  created_by: string;
}

export interface PromptTemplatesResponse {
  templates: PromptTemplate[];
  total_count: number;
}

export interface CreatePromptTemplateRequest {
  name: string;
  description: string;
  instructions: string;
  created_by: string;
}

