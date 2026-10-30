import type {
  APISource,
  SourcesResponse,
  DocumentMetadataItem,
  DocumentMetadataResponse,
  ChatRequest,
  ChatResponse,
  SystemAgent,
  SystemAgentsResponse,
  CommentaryAgent,
  CommentaryAgentsResponse,
  PromptTemplate,
  PromptTemplatesResponse,
  CreatePromptTemplateRequest,
  UpdatePromptTemplateRequest,
  QAQuestion,
  QAQuestionsResponse,
  CreateQAQuestionRequest,
  ExecuteQATestsRequest,
  ExecuteQATestsResponse,
  TemplateWithResultsResponse
} from '../types';
import { env } from './env';
import { supabase } from './supabase';

const API_BASE_URL = env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';
// const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8001';
// The dropdown/documents API uses the same base URL when running locally, or the research API in production
const RESEARCH_API_BASE_URL = env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';
// const RESEARCH_API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8001';

// Source IDs for Michigan laws
export const MCL_SOURCE_ID = '688a720bd2adcbdc6c76d1ee';
export const MAC_SOURCE_ID = '688a720cd2adcbdc6c76d1ef';

/** Always use this agent for document generation. */
export const DOCUMENT_GENERATION_AGENT_ID = '697bec1ac376b7041fd474d3';

export interface DocumentSummaryResponse {
  document_id: string;
  source_id: string;
  summary: string;
  timestamp: string;
}

/** Thrown when the document has no statute/rule text to summarize. */
export class DocumentSummaryUnavailableError extends Error {
  constructor(message = 'Document text is not available to summarize.') {
    super(message);
    this.name = 'DocumentSummaryUnavailableError';
  }
}

function isSummaryUnavailableDetail(detail: unknown): boolean {
  return (
    typeof detail === 'object' &&
    detail !== null &&
    'code' in detail &&
    (detail as { code?: string }).code === 'unavailable'
  );
}

// Types for dropdown API
export interface DropdownChapter {
  chapter: string;
  description: string;
  count: number;
}

export interface DropdownStatute {
  statute: string;
  description: string;
  count: number;
}

export interface DropdownSection {
  title: string;
  section_number: string;
}

export interface DropdownDepartment {
  department: string;
  count: number;
}

export interface DropdownBureau {
  bureau: string;
  count: number;
}

export interface DropdownRule {
  title: string;
  start: string | null;
  end: string | null;
}

export interface DropdownResponse {
  source_id: string;
  source_name: string;
  source_type: 'mcl' | 'mac' | 'unknown';
  chapters: DropdownChapter[];
  statutes: DropdownStatute[];
  sections: DropdownSection[];
  departments: DropdownDepartment[];
  bureaus: DropdownBureau[];
  rules: DropdownRule[];
}

export interface FilteredDocumentsResponse {
  documents: any[];
  total_count: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ConversationSummary {
  conversation_id: string;
  last_updated?: string;
  last_message_preview?: string;
  source_id?: string;
  doc_id?: string;
}

export interface ConversationMessageRecord {
  role: string;
  content: string;
  timestamp: string;
  sources?: any[];
  references?: any[];
  metadata?: Record<string, any>;
  /** Set by the backend on an answer the user stopped (PIP-1415). */
  stopped?: boolean;
}

export interface ConversationDetailResponse {
  conversation_id: string;
  user_id: string;
  owner_user_id?: string;
  messages: ConversationMessageRecord[];
  last_updated?: string;
  source_id?: string;
  doc_id?: string;
  is_shared?: boolean;
}

export interface ShareConversationResponse {
  conversation_id: string;
  user_id: string;
  is_shared: boolean;
  shared_at?: string;
}

export interface UserConversationsResponse {
  conversations: ConversationSummary[];
  pagination?: {
    limit: number;
    returned_count: number;
    has_more: boolean;
    next_cursor: string | null;
  };
}

export interface DeleteConversationsResponse {
  deleted_count: number;
}

interface WebSocketMessage {
  user_id: string;
  query: string;
  conversation_id?: string;
  source_id?: string;
}

interface StreamingResponse {
  type: 'metadata' | 'content' | 'sources' | 'done' | 'error';
  content?: string;
  metadata?: any;
  sources?: any[];
  error?: string;
  stats?: any;
}

class WebSocketManager {
  private ws: WebSocket | null = null;
  private messageQueue: WebSocketMessage[] = [];
  private isConnecting = false;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private messageHandler: ((data: StreamingResponse) => void) | null = null;
  private errorHandler: ((error: Error) => void) | null = null;
  private connectionHandler: ((connected: boolean) => void) | null = null;
  private keepAliveInterval: NodeJS.Timeout | null = null;

  connect(
    onMessage: (data: StreamingResponse) => void,
    onError: (error: Error) => void,
    onConnection?: (connected: boolean) => void
  ) {
    this.messageHandler = onMessage;
    this.errorHandler = onError;
    this.connectionHandler = onConnection;
    
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }

    if (this.isConnecting) {
      return;
    }

    this.isConnecting = true;
    // Use the research API URL for WebSocket
    // const wsUrl = 'wss://mackinac-research-api-production.up.railway.app';
    const wsUrl = env.VITE_WS_URL || 'ws://localhost:8001';
    
    try {
      this.ws = new WebSocket(`${wsUrl}/ws/chat`);

      this.ws.onopen = () => {
        console.log('WebSocket connected');
        this.isConnecting = false;
        this.connectionHandler?.(true);
        
        // Start keep-alive ping every 30 seconds
        if (this.keepAliveInterval) {
          clearInterval(this.keepAliveInterval);
        }
        this.keepAliveInterval = setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30000);
        
        // Send any queued messages
        while (this.messageQueue.length > 0) {
          const msg = this.messageQueue.shift();
          if (msg) {
            this.sendMessage(msg);
          }
        }
      };

      this.ws.onmessage = (event) => {
        console.log('WebSocket raw message received:', event.data);
        try {
          const data = JSON.parse(event.data);
          console.log('WebSocket parsed message:', data);
          this.messageHandler?.(data);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error, 'Raw data:', event.data);
        }
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.isConnecting = false;
        this.errorHandler?.(new Error('WebSocket connection error'));
      };

      this.ws.onclose = (event) => {
        console.log('WebSocket disconnected', {
          code: event.code,
          reason: event.reason,
          wasClean: event.wasClean
        });
        this.isConnecting = false;
        this.connectionHandler?.(false);
        
        // Only reconnect if it wasn't a clean close
        if (!event.wasClean) {
          // Attempt to reconnect after 3 seconds
          if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
          }
          this.reconnectTimeout = setTimeout(() => {
            if (this.messageHandler && this.errorHandler) {
              this.connect(this.messageHandler, this.errorHandler, this.connectionHandler);
            }
          }, 3000);
        }
      };
    } catch (error) {
      this.isConnecting = false;
      console.error('Error creating WebSocket:', error);
      this.errorHandler?.(error as Error);
    }
  }

  sendMessage(message: WebSocketMessage) {
    console.log('Sending WebSocket message:', message);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
      console.log('Message sent successfully');
    } else {
      console.log('WebSocket not connected, queuing message');
      // Queue the message to be sent when connected
      this.messageQueue.push(message);
      // Try to connect if not already
      if (this.messageHandler && this.errorHandler) {
        this.connect(this.messageHandler, this.errorHandler, this.connectionHandler);
      }
    }
  }

  disconnect() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.keepAliveInterval) {
      clearInterval(this.keepAliveInterval);
      this.keepAliveInterval = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

export const webSocketManager = new WebSocketManager();

export const api = {
  // Get available sources
  async getSources(): Promise<APISource[]> {
    console.log('[API] getSources: Fetching sources from:', `${API_BASE_URL}/sources`);
    try {
      const response = await fetch(`${API_BASE_URL}/sources`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      console.log('[API] getSources: Response status:', response.status, response.statusText);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: SourcesResponse = await response.json();
      console.log('[API] getSources: Response data:', JSON.stringify(data, null, 2));
      console.log('[API] getSources: Returning sources:', JSON.stringify(data.sources, null, 2));
      return data.sources;
    } catch (error) {
      console.error('[API] getSources: Error fetching sources:', error);
      throw error;
    }
  },

  // Batch-fetch metadata for a list of document IDs (used to correct
  // stale Recently Viewed entries in localStorage)
  async getDocumentsMetadata(docIds: string[]): Promise<DocumentMetadataItem[]> {
    if (docIds.length === 0) return [];
    try {
      const response = await fetch(`${API_BASE_URL}/documents/metadata`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ doc_ids: docIds }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: DocumentMetadataResponse = await response.json();
      return data.documents;
    } catch (error) {
      console.error('[API] getDocumentsMetadata: Error fetching document metadata:', error);
      throw error;
    }
  },

  // Send chat message
  async sendChatMessage(request: ChatRequest): Promise<ChatResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error sending chat message:', error);
      throw error;
    }
  },

  // Get document summary
  async getDocumentSummary(sourceId: string, documentId: string, forceRegenerate: boolean = false): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}/documents/${documentId}/summary?force_regenerate=${forceRegenerate}`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching document summary:', error);
      throw error;
    }
  },

  async getCachedDocumentSummaryByDocId(
    docId: string,
    options?: { signal?: AbortSignal }
  ): Promise<DocumentSummaryResponse | null> {
    const url = `${API_BASE_URL}/summary/${encodeURIComponent(docId)}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        accept: 'application/json',
      },
      signal: options?.signal,
    });

    // Cache miss, missing document, or an older API that doesn't yet emit
    // `{code: not_generated}` — all mean "nothing to show" on the Summary tab.
    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (isSummaryUnavailableDetail(errorData.detail)) {
        throw new DocumentSummaryUnavailableError();
      }
      const detail =
        typeof errorData.detail === 'string'
          ? errorData.detail
          : `Failed to load document summary: ${response.status}`;
      throw new Error(detail);
    }

    return response.json();
  },

  // Get document summary by doc_id (new endpoint)
  async getDocumentSummaryByDocId(
    docId: string,
    forceRegenerate: boolean = false
  ): Promise<DocumentSummaryResponse> {
    const params = forceRegenerate ? '?force_regenerate=true' : '';
    const url = `${API_BASE_URL}/summary/${encodeURIComponent(docId)}${params}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (isSummaryUnavailableDetail(errorData.detail)) {
        throw new DocumentSummaryUnavailableError();
      }
      const detail =
        typeof errorData.detail === 'string'
          ? errorData.detail
          : `Failed to generate document summary: ${response.status}`;
      throw new Error(detail);
    }

    return response.json();
  },

  // Get source details
  async getSource(sourceId: string): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching source:', error);
      throw error;
    }
  },

  // Get source documents
  async getSourceDocuments(sourceId: string, page: number = 1, pageSize: number = 20): Promise<any> {
    console.log('[API] getSourceDocuments: Fetching documents for source:', sourceId, 'page:', page, 'pageSize:', pageSize);
    console.log('[API] getSourceDocuments: URL:', `${API_BASE_URL}/sources/${sourceId}/documents?page=${page}&page_size=${pageSize}`);
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}/documents?page=${page}&page_size=${pageSize}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      console.log('[API] getSourceDocuments: Response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[API] getSourceDocuments: Error response:', errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[API] getSourceDocuments: Response data:', JSON.stringify(data, null, 2));
      console.log('[API] getSourceDocuments: Number of documents:', data.documents?.length || 0);
      return data;
    } catch (error) {
      console.error('[API] getSourceDocuments: Error fetching source documents:', error);
      throw error;
    }
  },

  // Get ALL source documents with pagination (for hierarchy building)
  async getAllSourceDocuments(
    sourceId: string, 
    onProgress?: (current: number, total: number) => void
  ): Promise<any[]> {
    console.log('[API] getAllSourceDocuments: Starting to fetch all documents for source:', sourceId);
    
    const PAGE_SIZE = 100; // Maximum allowed by API
    const allDocuments: any[] = [];
    
    try {
      // First request to get total count
      const firstPage = await this.getSourceDocuments(sourceId, 1, PAGE_SIZE);
      const totalCount = firstPage.total_count || 0;
      allDocuments.push(...firstPage.documents);
      
      console.log('[API] getAllSourceDocuments: Total documents:', totalCount);
      onProgress?.(allDocuments.length, totalCount);
      
      if (totalCount <= PAGE_SIZE) {
        return allDocuments;
      }
      
      // Calculate remaining pages
      const totalPages = Math.ceil(totalCount / PAGE_SIZE);
      console.log('[API] getAllSourceDocuments: Total pages:', totalPages);
      
      // Fetch remaining pages (with rate limiting - 10 concurrent requests max)
      const BATCH_SIZE = 10;
      for (let batchStart = 2; batchStart <= totalPages; batchStart += BATCH_SIZE) {
        const batchEnd = Math.min(batchStart + BATCH_SIZE - 1, totalPages);
        const batchPromises = [];
        
        for (let page = batchStart; page <= batchEnd; page++) {
          batchPromises.push(this.getSourceDocuments(sourceId, page, PAGE_SIZE));
        }
        
        const batchResults = await Promise.all(batchPromises);
        
        for (const result of batchResults) {
          allDocuments.push(...result.documents);
          onProgress?.(allDocuments.length, totalCount);
        }
        
        // No delay needed - modern APIs can handle concurrent requests
      }
      
      console.log('[API] getAllSourceDocuments: Finished fetching. Total documents:', allDocuments.length);
      return allDocuments;
    } catch (error) {
      console.error('[API] getAllSourceDocuments: Error fetching all documents:', error);
      throw error;
    }
  },

  // Get document commentary
  async getDocumentCommentary(sourceId: string, documentId: string, forceRegenerate: boolean = false): Promise<any> {
    console.log('[API] getDocumentCommentary: Fetching commentary for source:', sourceId, 'document:', documentId, 'forceRegenerate:', forceRegenerate);
    console.log('[API] getDocumentCommentary: URL:', `${API_BASE_URL}/sources/${sourceId}/documents/${documentId}/commentary?force_regenerate=${forceRegenerate}`);
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}/documents/${documentId}/commentary?force_regenerate=${forceRegenerate}`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
        },
      });

      console.log('[API] getDocumentCommentary: Response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[API] getDocumentCommentary: Error response:', errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[API] getDocumentCommentary: Response data:', JSON.stringify(data, null, 2));
      console.log('[API] getDocumentCommentary: Number of commentaries:', data.commentaries?.length || 0);
      return data;
    } catch (error) {
      console.error('[API] getDocumentCommentary: Error fetching document commentary:', error);
      throw error;
    }
  },

  // Get document content
  async getDocument(docId: string): Promise<any> {
    console.log('[API] getDocument: Fetching document for doc_id:', docId);
    console.log('[API] getDocument: URL:', `${API_BASE_URL}/documents/${docId}`);
    try {
      const response = await fetch(`${API_BASE_URL}/documents/${docId}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      console.log('[API] getDocument: Response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[API] getDocument: Error response:', errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[API] getDocument: Response data:', JSON.stringify(data, null, 2));
      return data;
    } catch (error) {
      console.error('[API] getDocument: Error fetching document:', error);
      throw error;
    }
  },

  // Get system admin agents
  async getSystemAdminAgents(): Promise<SystemAgent[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/agents/system_admin`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: SystemAgentsResponse = await response.json();
      return data.agents;
    } catch (error) {
      console.error('Error fetching system admin agents:', error);
      throw error;
    }
  },

  // Get all agents
  async getAgents(): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/agents`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching agents:', error);
      throw error;
    }
  },

  // Create agent
  async createAgent(agentData: {
    user_id: string;
    user_email?: string;
    source_id?: string; // Optional - not needed for document generation agents
    name: string;
    instructions: string;
    description?: string;
  }): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/agents`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(agentData),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: `HTTP error! status: ${response.status}` }));
        throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating agent:', error);
      throw error;
    }
  },

  // Get agent by ID
  async getAgent(agentId: string): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/agents/${agentId}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching agent:', error);
      throw error;
    }
  },

  // Get commentary agents for a source
  async getSourceCommentaryAgents(sourceId: string): Promise<CommentaryAgent[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}/commentary-agents`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: CommentaryAgentsResponse = await response.json();
      return data.agents;
    } catch (error) {
      console.error('Error fetching source commentary agents:', error);
      throw error;
    }
  },

  // Create commentary agent
  async createCommentaryAgent(agentData: Partial<CommentaryAgent>): Promise<CommentaryAgent> {
    try {
      const response = await fetch(`${API_BASE_URL}/commentary-agents`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(agentData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating commentary agent:', error);
      throw error;
    }
  },

  // Update commentary agent
  async updateCommentaryAgent(agentId: string, agentData: Partial<CommentaryAgent>): Promise<CommentaryAgent> {
    try {
      const response = await fetch(`${API_BASE_URL}/commentary-agents/${agentId}`, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(agentData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating commentary agent:', error);
      throw error;
    }
  },

  // Delete commentary agent
  async deleteCommentaryAgent(agentId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/commentary-agents/${agentId}`, {
        method: 'DELETE',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      console.error('Error deleting commentary agent:', error);
      throw error;
    }
  },

  // Feed chat
  async feedChat(chatData: any): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/feed-chat`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chatData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error feeding chat:', error);
      throw error;
    }
  },

  // Search source documents
  async searchSourceDocuments(sourceId: string, query: string, page: number = 1, pageSize: number = 20, limit: number = 100): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}/search?query=${encodeURIComponent(query)}&page=${page}&page_size=${pageSize}&limit=${limit}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error searching source documents:', error);
      throw error;
    }
  },

  // Get user conversations
  async getUserConversations(
    userId: string,
    sourceId?: string,
    docId?: string,
    limit: number = 50,
    beforeLastUpdated?: string
  ): Promise<UserConversationsResponse> {
    try {
      const url = new URL(`${API_BASE_URL}/conversations/${userId}`);
      if (sourceId) {
        url.searchParams.append('source_id', sourceId);
      }
      if (docId) {
        url.searchParams.append('doc_id', docId);
      }
      url.searchParams.append('limit', String(limit));
      if (beforeLastUpdated) {
        url.searchParams.append('before_last_updated', beforeLastUpdated);
      }
      
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching user conversations:', error);
      throw error;
    }
  },

  // Get specific conversation details
  async getConversation(userId: string, conversationId: string): Promise<ConversationDetailResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/conversations/${userId}/${conversationId}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching conversation:', error);
      throw error;
    }
  },

  async deleteConversation(userId: string, conversationId: string): Promise<DeleteConversationsResponse> {
    const response = await fetch(`${API_BASE_URL}/conversations/${userId}/${conversationId}`, {
      method: 'DELETE',
      headers: {
        'accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  },

  async deleteConversations(
    userId: string,
    conversationIds: string[]
  ): Promise<DeleteConversationsResponse> {
    const url = new URL(`${API_BASE_URL}/conversations/${userId}`);
    for (const conversationId of conversationIds) {
      url.searchParams.append('conversation_ids', conversationId);
    }

    const response = await fetch(url.toString(), {
      method: 'DELETE',
      headers: {
        'accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  },

  // Mark a conversation as shareable for link-based access
  async shareConversation(userId: string, conversationId: string): Promise<ShareConversationResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/conversations/${userId}/${conversationId}/share`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error sharing conversation:', error);
      throw error;
    }
  },

  // Prompt Templates API
  async getPromptTemplates(page: number = 1, pageSize: number = 20): Promise<PromptTemplatesResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/prompt-templates?page=${page}&page_size=${pageSize}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching prompt templates:', error);
      throw error;
    }
  },

  async getPromptTemplate(templateId: string): Promise<PromptTemplate> {
    try {
      const response = await fetch(`${API_BASE_URL}/prompt-templates/${templateId}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching prompt template:', error);
      throw error;
    }
  },

  async createPromptTemplate(templateData: CreatePromptTemplateRequest): Promise<PromptTemplate> {
    try {
      const response = await fetch(`${API_BASE_URL}/prompt-templates`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(templateData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating prompt template:', error);
      throw error;
    }
  },

  async updatePromptTemplate(templateId: string, templateData: UpdatePromptTemplateRequest): Promise<PromptTemplate> {
    try {
      const response = await fetch(`${API_BASE_URL}/prompt-templates/${templateId}`, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(templateData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating prompt template:', error);
      throw error;
    }
  },

  async deletePromptTemplate(templateId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/prompt-templates/${templateId}`, {
        method: 'DELETE',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      console.error('Error deleting prompt template:', error);
      throw error;
    }
  },

  async activatePromptTemplate(templateId: string): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/prompt-templates/${templateId}/activate`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error activating prompt template:', error);
      throw error;
    }
  },

  // Document prompt templates API (separate collection for document-generation agent)
  async getDocumentPromptTemplates(page: number = 1, pageSize: number = 20): Promise<PromptTemplatesResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/document-prompt-templates?page=${page}&page_size=${pageSize}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching document prompt templates:', error);
      throw error;
    }
  },

  async getDocumentPromptTemplate(templateId: string): Promise<PromptTemplate> {
    try {
      const response = await fetch(`${API_BASE_URL}/document-prompt-templates/${templateId}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching document prompt template:', error);
      throw error;
    }
  },

  async createDocumentPromptTemplate(templateData: CreatePromptTemplateRequest): Promise<PromptTemplate> {
    try {
      const response = await fetch(`${API_BASE_URL}/document-prompt-templates`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(templateData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating document prompt template:', error);
      throw error;
    }
  },

  async updateDocumentPromptTemplate(templateId: string, templateData: UpdatePromptTemplateRequest): Promise<PromptTemplate> {
    try {
      const response = await fetch(`${API_BASE_URL}/document-prompt-templates/${templateId}`, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(templateData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating document prompt template:', error);
      throw error;
    }
  },

  async deleteDocumentPromptTemplate(templateId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/document-prompt-templates/${templateId}`, {
        method: 'DELETE',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      console.error('Error deleting document prompt template:', error);
      throw error;
    }
  },

  async activateDocumentPromptTemplate(templateId: string): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/document-prompt-templates/${templateId}/activate`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error activating document prompt template:', error);
      throw error;
    }
  },

  // Q&A Questions API
  async getQAQuestions(page: number = 1, pageSize: number = 20): Promise<QAQuestionsResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/qa-questions?page=${page}&page_size=${pageSize}`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching Q&A questions:', error);
      throw error;
    }
  },

  async createQAQuestion(questionData: CreateQAQuestionRequest): Promise<QAQuestion> {
    try {
      const response = await fetch(`${API_BASE_URL}/qa-questions`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(questionData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error creating Q&A question:', error);
      throw error;
    }
  },

  async updateQAQuestion(questionId: string, questionData: Partial<CreateQAQuestionRequest>): Promise<QAQuestion> {
    try {
      const response = await fetch(`${API_BASE_URL}/qa-questions/${questionId}`, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(questionData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error updating Q&A question:', error);
      throw error;
    }
  },

  async deleteQAQuestion(questionId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/qa-questions/${questionId}`, {
        method: 'DELETE',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      console.error('Error deleting Q&A question:', error);
      throw error;
    }
  },

  async getPromptTemplateWithResults(templateId: string): Promise<TemplateWithResultsResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/prompt-templates/${templateId}/with-results`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching prompt template with results:', error);
      throw error;
    }
  },

  async executeQATests(executeData: ExecuteQATestsRequest): Promise<ExecuteQATestsResponse> {
    try {
      console.log('Executing Q&A tests with data:', executeData);
      const response = await fetch(`${API_BASE_URL}/qa-tests/execute`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(executeData),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error Response:', errorText);
        throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
      }

      const result = await response.json();
      console.log('Q&A tests execution result:', result);
      return result;
    } catch (error) {
      console.error('Error executing Q&A tests:', error);
      throw error;
    }
  },

  // Get dropdown options for hierarchical filters
  async getDropdownOptions(
    sourceId: string,
    filters?: {
      chapter?: string;
      statute?: string;
      department?: string;
      bureau?: string;
    }
  ): Promise<DropdownResponse> {
    console.log('[API] getDropdownOptions: Fetching dropdown data for source:', sourceId, 'filters:', filters);
    try {
      const response = await fetch(`${RESEARCH_API_BASE_URL}/sources/${sourceId}/dropdowns`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(filters || {}),
      });

      console.log('[API] getDropdownOptions: Response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[API] getDropdownOptions: Error response:', errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[API] getDropdownOptions: Response data:', data);
      return data;
    } catch (error) {
      console.error('[API] getDropdownOptions: Error fetching dropdown options:', error);
      throw error;
    }
  },

  // Get filtered documents based on selected criteria
  async getFilteredDocuments(
    sourceId: string,
    filters: {
      chapters?: string[];
      statutes?: string[];
      sections?: string[];
      departments?: string[];
      bureaus?: string[];
      page?: number;
      page_size?: number;
    }
  ): Promise<FilteredDocumentsResponse> {
    console.log('[API] getFilteredDocuments: Fetching documents for source:', sourceId, 'filters:', filters);
    try {
      // Build request body with filters and pagination
      const requestBody: Record<string, any> = {
        page: filters.page || 1,
        page_size: filters.page_size || 20
      };
      
      if (filters.chapters && filters.chapters.length > 0) requestBody.chapters = filters.chapters;
      if (filters.statutes && filters.statutes.length > 0) requestBody.statutes = filters.statutes;
      if (filters.sections && filters.sections.length > 0) requestBody.sections = filters.sections;
      if (filters.departments && filters.departments.length > 0) requestBody.departments = filters.departments;
      if (filters.bureaus && filters.bureaus.length > 0) requestBody.bureaus = filters.bureaus;

      const url = `${RESEARCH_API_BASE_URL}/sources/${sourceId}/documents/filter`;
      console.log('[API] getFilteredDocuments: URL:', url, 'Body:', requestBody);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      console.log('[API] getFilteredDocuments: Response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[API] getFilteredDocuments: Error response:', errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[API] getFilteredDocuments: Response data - total:', data.total_count, 'page:', data.page);
      return data;
    } catch (error) {
      console.error('[API] getFilteredDocuments: Error fetching filtered documents:', error);
      throw error;
    }
  },

  // Simple chat stream with file upload and web search support
  async simpleChatStream(
    user_id: string,
    query: string,
    conversation_id?: string,
    source_id?: string,
    doc_id?: string,
    files?: File[],
    conversation?: Array<{ role: string; content: string }>,
    web_search?: boolean,  // Enable web search for this request
    reasoning?: boolean,  // Use reasoning effort on the web-search call
    onToken?: (data: any) => void,
    onStatus?: (message: string) => void,
    onFinal?: (data: any) => void,
    onCompletion?: (data: any) => void,
    onError?: (error: string) => void,
    options?: {
      mode?: "classic" | "agentic";
      onAnswerReset?: () => void;
      /** Abort to stop the request; the backend cancels it when the connection closes. */
      signal?: AbortSignal;
    }
  ): Promise<void> {
    const signal = options?.signal;
    try {
      const formData = new FormData();
      formData.append('user_id', user_id);
      formData.append('query', query);
      if (conversation_id && conversation_id.trim() !== '') {
        formData.append('conversation_id', conversation_id);
      }
      if (source_id) formData.append('source_id', source_id);
      if (doc_id) formData.append('doc_id', doc_id);
      
      // Add web_search and reasoning flags
      formData.append('web_search', String(web_search || false));
      formData.append('reasoning', String(reasoning || false));

      // Add conversation history if provided
      if (conversation && conversation.length > 0) {
        formData.append('conversation', JSON.stringify(conversation));
      }
      
      // Add files if any
      if (files && files.length > 0) {
        for (const file of files) {
          formData.append('files', file);
        }
      }

      const streamPath = options?.mode === "agentic"
        ? "/agentic_chat_stream"
        : "/simple_chat_stream";
      const response = await fetch(`${API_BASE_URL}${streamPath}`, {
        method: 'POST',
        body: formData,
        signal
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      if (!reader) {
        throw new Error('No reader available');
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          // Stopped: nothing more from this request should reach the screen.
          if (signal?.aborted) return;
          if (line.trim() === '') continue;
          
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'token':
                  onToken?.(data);
                  break;
                case 'status':
                  onStatus?.(data.message);
                  break;
                case 'final':
                  onFinal?.(data);
                  break;
                case 'completion':
                  onCompletion?.(data);
                  break;
                case 'error':
                  onError?.(data.error);
                  break;
                case 'answer_reset':
                  options?.onAnswerReset?.();
                  break;
                case 'tool_call':
                  break;
              }
            } catch (e) {
              console.error('Error parsing streaming data:', e);
            }
          }
        }
      }
    } catch (error) {
      // A stop is not a failure: the caller already showed the stopped state.
      if (signal?.aborted) return;
      console.error('Streaming error:', error);
      onError?.(error instanceof Error ? error.message : 'Unknown error occurred');
    }
  },

  // ============================================
  // Document Generation API
  // ============================================

  /**
   * Generate or update document content using AI
   */
  async generateDocumentContent(
    documentId: string,
    userMessage: string,
    agentId?: string,
    agentInstructions?: string,
    summary?: string
  ): Promise<{
    document_id: string;
    project_id: string;
    content: string;
    title: string;
    status: string;
    word_count: number;
    is_update: boolean;
    timestamp: string;
  }> {
    console.log('🚀 [API] Generating document content...');
    console.log('📄 Document ID:', documentId);
    console.log('💬 User message:', userMessage.substring(0, 100) + (userMessage.length > 100 ? '...' : ''));
    if (summary) console.log('📋 Using summary for generation');
    
    const resolvedAgentId = agentId ?? DOCUMENT_GENERATION_AGENT_ID;

    const body: {
      user_message: string;
      agent_id: string;
      agent_instructions?: string;
      summary?: string;
    } = {
      user_message: userMessage,
      agent_id: resolvedAgentId,
    };
    
    if (agentInstructions?.trim()) body.agent_instructions = agentInstructions.trim();
    if (summary?.trim()) body.summary = summary.trim();
    
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('❌ [API] Document generation failed:', errorData);
      throw new Error(errorData.detail || `Failed to generate document: ${response.status}`);
    }

    const data = await response.json();
    console.log('✅ [API] Document generated successfully');
    console.log('📊 Word count:', data.word_count);
    console.log('📝 Is update:', data.is_update);
    return data;
  },

  /**
   * Stream document content (SSE). Call onChunk for each token; then call saveDocumentAfterStream when done.
   * Optional agent_instructions: when provided, backend uses it instead of fetching by agent_id.
   */
  async streamDocumentContent(
    documentId: string,
    userMessage: string,
    onChunk: (chunk: string) => void,
    agentId?: string,
    agentInstructions?: string
  ): Promise<void> {
    const body: { user_message: string; agent_id: string; agent_instructions?: string } = {
      user_message: userMessage,
      agent_id: agentId ?? DOCUMENT_GENERATION_AGENT_ID,
    };
    if (agentInstructions?.trim()) body.agent_instructions = agentInstructions.trim();
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/generate/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Stream failed: ${response.status}`);
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    if (!reader) throw new Error('No reader');
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.error) throw new Error(data.error);
            if (data.content) onChunk(data.content);
            if (data.done) return;
          } catch (e) {
            if (e instanceof Error && e.message !== 'Unexpected end of JSON input') throw e;
          }
        }
      }
    }
  },

  /**
   * Save document content and messages after stream (separate service). Call after stream completes.
   */
  async saveDocumentAfterStream(
    documentId: string,
    content: string,
    userMessage: string
  ): Promise<{ status: string; document_id: string }> {
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/generate/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, user_message: userMessage }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.detail || `Save failed: ${response.status}`);
    }
    return response.json();
  },

  /**
   * Chat with document (question collection flow)
   */
  async chatDocumentContent(
    documentId: string,
    userMessage: string,
    agentId?: string,
    agentInstructions?: string
  ): Promise<{
    document_id: string;
    project_id: string;
    message: string;
    summary_generated: boolean;
    summary: string | null;
    timestamp: string;
  }> {
    console.log('💬 [API] Chatting with document:', documentId);
    
    const body: {
      user_message: string;
      agent_id?: string;
      agent_instructions?: string;
    } = {
      user_message: userMessage,
    };
    
    if (agentId) body.agent_id = agentId;
    if (agentInstructions?.trim()) body.agent_instructions = agentInstructions.trim();
    
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('❌ [API] Document chat failed:', errorData);
      throw new Error(errorData.detail || `Failed to chat with document: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('✅ [API] Document chat successful');
    console.log('📋 Summary generated:', data.summary_generated);
    return data;
  },

  /**
   * Get the current document chat state (conversation, summary)
   */
  async getDocumentChat(documentId: string): Promise<{
    document_id: string;
    project_id?: string;
    conversation: Array<{ role: string; content: string; timestamp: string }>;
    summary_generated: boolean;
    summary: string | null;
  }> {
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/chat`);
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Failed to get document chat: ${response.status}`);
    }
    return response.json();
  },

  /**
   * Reset (clear) the document chat session so the user can start over
   */
  async resetDocumentChat(documentId: string): Promise<{ status: string; document_id: string }> {
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/chat`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Failed to reset document chat: ${response.status}`);
    }
    return response.json();
  },

  /**
   * Get document message history
   */
  async getDocumentMessages(documentId: string): Promise<{
    document_id: string;
    project_id: string;
    title: string;
    messages: Array<{
      id: string;
      role: string;
      content: string;
      created_at: string;
    }>;
    message_count: number;
  }> {
    console.log('📜 [API] Fetching document messages for:', documentId);
    
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/messages`, {
      method: 'GET',
      headers: {
        'accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Failed to fetch messages: ${response.status}`);
    }

    const data = await response.json();
    console.log('✅ [API] Messages fetched:', data.message_count);
    return data;
  },

  /**
   * Get project context for a document (files, linked docs, links, highlights, notes)
   */
  async getDocumentContext(documentId: string): Promise<{
    document_id: string;
    project_id: string;
    context: {
      files_count: number;
      linked_documents_count: number;
      links_count: number;
      highlights_count: number;
      notes_count: number;
      files: Array<{ id: string; name: string; type: string; ai_text_preview: string }>;
      linked_documents: Array<{ id: string; title: string; source_type: string; section_number: string; description_preview: string }>;
      links: Array<{ id: string; title: string; url: string; archive_title?: string; archive_description_preview?: string }>;
      highlights: Array<{ id: string; text: string; note: string; color: string; tags: string[] }>;
      notes: Array<{ id: string; title: string; content_preview: string }>;
    };
  }> {
    console.log('📚 [API] Fetching document context for:', documentId);
    
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/context`, {
      method: 'GET',
      headers: {
        'accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Failed to fetch context: ${response.status}`);
    }

    const data = await response.json();
    console.log('✅ [API] Context fetched - Files:', data.context.files_count,
                'Linked (Law):', data.context.linked_documents_count,
                'Links:', data.context.links_count,
                'Highlights:', data.context.highlights_count,
                'Notes:', data.context.notes_count);
    return data;
  },

  /**
   * Export document to PDF
   */
  async exportDocumentToPdf(documentId: string): Promise<Blob> {
    console.log('📄 [API] Exporting document to PDF:', documentId);
    
    const response = await fetch(`${API_BASE_URL}/projects/documents/${documentId}/export/pdf`, {
      method: 'GET',
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Failed to export PDF: ${response.status}`);
    }

    const blob = await response.blob();
    console.log('✅ [API] PDF exported, size:', blob.size, 'bytes');
    return blob;
  },
};

/** Response from POST /bills/{id}/relevance (PIP-685 Zone A). */
export interface BillRelevanceResponse {
  bill_id: string;
  /** 0–100. Floored bills (is_excluded) always have score=1 (PIP-1086). */
  score: number | null;
  data_completeness: number;
  website_topics: string[];
  /** Every assigned topic is always-exclude; score is floored, bill stays visible. */
  is_excluded?: boolean;
  /** Website topics that triggered the exclusion. */
  exclusion_topics?: string[];
  /** `no_always` | `no_unless_only`. */
  exclusion_rule?: string | null;
  algo_version: string;
  computed_at: string;
  cached: boolean;
}

async function billApiHeaders(): Promise<HeadersInit> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Not authenticated');
  }
  return {
    accept: 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  };
}

/** Compute (or fetch cached) bill relevance score via Railway FastAPI. */
export async function computeBillRelevance(
  billId: string,
  options?: { force?: boolean }
): Promise<BillRelevanceResponse> {
  const params = options?.force ? '?force=true' : '';
  const response = await fetch(
    `${API_BASE_URL}/bills/${encodeURIComponent(billId)}/relevance${params}`,
    {
      method: 'POST',
      headers: await billApiHeaders(),
    }
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const detail =
      typeof errorData.detail === 'string'
        ? errorData.detail
        : `Failed to compute relevance: ${response.status}`;
    throw new Error(detail);
  }

  return response.json();
}

/** AI-suggested MCPP position values — same set as human positions (PIP-993). */
export type AiSuggestedPosition =
  | 'support'
  | 'oppose'
  | 'neutral'
  | 'no_position';

/** Citation entry in an AI position suggestion (PIP-855 jsonb shape). */
export interface AiPositionCitation {
  source_url: string | null;
  title: string | null;
  source_type: string | null;
  published_date: string | null;
  excerpt: string;
  supports: boolean;
  vector_id?: string;
  section?: string | null;
}

/** Response from GET/POST /bills/{id}/position-suggestion (PIP-856 T4). */
export interface AiPositionSuggestionResponse {
  id: string;
  bill_id: string;
  position: AiSuggestedPosition;
  basis_tier: number;
  confidence: number | null;
  basis_summary: string | null;
  rationale: string | null;
  citations: AiPositionCitation[];
  requires_human_review: boolean;
  model_version: string | null;
  corpus_snapshot: string | null;
  created_at: string;
  used_full_text: boolean;
  cached: boolean;
}

/** Fetch the stored AI position suggestion; null when none exists yet. */
export async function getAiPositionSuggestion(
  billId: string
): Promise<AiPositionSuggestionResponse | null> {
  const response = await fetch(
    `${API_BASE_URL}/bills/${encodeURIComponent(billId)}/position-suggestion`,
    { headers: await billApiHeaders() }
  );

  if (response.status === 404) return null;
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const detail =
      typeof errorData.detail === 'string'
        ? errorData.detail
        : `Failed to fetch position suggestion: ${response.status}`;
    throw new Error(detail);
  }

  return response.json();
}

/** Generate (or fetch cached) AI position suggestion via Railway FastAPI. */
export async function generateAiPositionSuggestion(
  billId: string,
  options?: { force?: boolean }
): Promise<AiPositionSuggestionResponse> {
  const params = options?.force ? '?force=true' : '';
  const response = await fetch(
    `${API_BASE_URL}/bills/${encodeURIComponent(billId)}/position-suggestion${params}`,
    {
      method: 'POST',
      headers: await billApiHeaders(),
    }
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const detail =
      typeof errorData.detail === 'string'
        ? errorData.detail
        : `Failed to generate position suggestion: ${response.status}`;
    throw new Error(detail);
  }

  return response.json();
}

/** Response from GET/POST /bills/{id}/summary (PIP-1087). */
export interface BillSummaryResponse {
  id: string;
  bill_id: string;
  summary: string;
  source_document_id: string | null;
  source_content_hash: string | null;
  used_full_text: boolean;
  model_version: string | null;
  created_at: string;
  cached: boolean;
}

/** Thrown when stored bill HTML is missing so a summary cannot be generated. */
export class BillSummaryUnavailableError extends Error {
  readonly reason = 'no_bill_text';

  constructor(message = 'Full bill text is not available to summarize.') {
    super(message);
    this.name = 'BillSummaryUnavailableError';
  }
}

function isUnavailableDetail(detail: unknown): boolean {
  return (
    typeof detail === 'object' &&
    detail !== null &&
    'code' in detail &&
    (detail as { code?: string }).code === 'unavailable'
  );
}

function summaryErrorMessage(
  errorData: { detail?: unknown },
  fallback: string
): string {
  if (typeof errorData.detail === 'string') return errorData.detail;
  return fallback;
}

/** Fetch the stored generated summary; null when none exists yet. */
export async function getBillSummary(
  billId: string
): Promise<BillSummaryResponse | null> {
  const response = await fetch(
    `${API_BASE_URL}/bills/${encodeURIComponent(billId)}/summary`,
    { headers: await billApiHeaders() }
  );

  if (response.status === 404) return null;
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      summaryErrorMessage(
        errorData,
        `Failed to fetch bill summary: ${response.status}`
      )
    );
  }

  return response.json();
}

/** Generate (or fetch cached) plain-English bill summary via Railway FastAPI. */
export async function generateBillSummary(
  billId: string,
  options?: { force?: boolean }
): Promise<BillSummaryResponse> {
  const params = options?.force ? '?force=true' : '';
  const response = await fetch(
    `${API_BASE_URL}/bills/${encodeURIComponent(billId)}/summary${params}`,
    {
      method: 'POST',
      headers: await billApiHeaders(),
    }
  );

  if (response.status === 422) {
    const errorData = await response.json().catch(() => ({}));
    if (isUnavailableDetail(errorData.detail)) {
      throw new BillSummaryUnavailableError();
    }
    throw new Error(
      summaryErrorMessage(
        errorData,
        `Failed to generate bill summary: ${response.status}`
      )
    );
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      summaryErrorMessage(
        errorData,
        `Failed to generate bill summary: ${response.status}`
      )
    );
  }

  return response.json();
}

/** One legislature list-scan, scheduled or started from the feed (PIP-1128). */
export interface BillSyncFoundItem {
  source_id: string | null;
  bill_type: string | null;
  bill_number: string | null;
  title: string;
  result: string;
}

export interface BillSyncRun {
  run_id: string;
  status: string;
  mode: string;
  trigger: string | null;
  phase: string | null;
  legislative_cycle: string | null;
  session: string | null;
  started_at: string | null;
  finished_at: string | null;
  list_rows: number;
  detail_fetched: number;
  inserted: number;
  updated: number;
  existing_changed: number;
  errors: number;
  error_summary: string | null;
  found: BillSyncFoundItem[];
  requested_by: string | null;
  requested_by_name: string | null;
  requested_by_email: string | null;
}

export interface StartBillSyncResponse {
  started: boolean;
  run: BillSyncRun;
}

async function readBillSyncError(response: Response, fallback: string): Promise<never> {
  const errorData = await response.json().catch(() => ({}));
  const detail =
    typeof errorData.detail === 'string' ? errorData.detail : fallback;
  throw new Error(detail);
}

/** Queue a current-session new-bills check. A run already in progress is returned. */
export async function startBillSync(): Promise<StartBillSyncResponse> {
  const response = await fetch(`${API_BASE_URL}/bills/sync`, {
    method: 'POST',
    headers: await billApiHeaders(),
  });
  if (!response.ok) {
    return readBillSyncError(response, `Failed to start bill check: ${response.status}`);
  }
  return response.json();
}

/** Recent bill scrape runs for the feed status line and the runs log. */
export async function listBillSyncRuns(options?: {
  limit?: number;
  trigger?: 'manual' | 'schedule';
  cycle?: string;
}): Promise<BillSyncRun[]> {
  const params = new URLSearchParams();
  params.set('limit', String(options?.limit ?? 50));
  params.set('cycle', options?.cycle ?? '2025-2026');
  if (options?.trigger) params.set('trigger', options.trigger);
  const response = await fetch(`${API_BASE_URL}/bills/sync/runs?${params}`, {
    headers: await billApiHeaders(),
  });
  if (!response.ok) {
    return readBillSyncError(response, `Failed to load sync runs: ${response.status}`);
  }
  return response.json();
}