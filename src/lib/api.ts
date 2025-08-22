import type { 
  APISource, 
  SourcesResponse, 
  ChatRequest, 
  ChatResponse,
  SystemAgent,
  SystemAgentsResponse,
  CommentaryAgent,
  CommentaryAgentsResponse
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';


export const api = {
  // Get available sources
  async getSources(): Promise<APISource[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/sources`, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: SourcesResponse = await response.json();
      return data.sources;
    } catch (error) {
      console.error('Error fetching sources:', error);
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
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}/documents?page=${page}&page_size=${pageSize}`, {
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
      console.error('Error fetching source documents:', error);
      throw error;
    }
  },

  // Get document commentary
  async getDocumentCommentary(sourceId: string, documentId: string, forceRegenerate: boolean = false): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/sources/${sourceId}/documents/${documentId}/commentary?force_regenerate=${forceRegenerate}`, {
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
      console.error('Error fetching document commentary:', error);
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
    source_id: string;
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
        throw new Error(`HTTP error! status: ${response.status}`);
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
  async getUserConversations(userId: string, sourceId?: string, docId?: string): Promise<any> {
    try {
      const url = new URL(`${API_BASE_URL}/conversations/${userId}`);
      if (sourceId) {
        url.searchParams.append('source_id', sourceId);
      }
      if (docId) {
        url.searchParams.append('doc_id', docId);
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
  async getConversation(userId: string, conversationId: string): Promise<any> {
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
}; 