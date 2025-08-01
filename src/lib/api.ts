import type { APISource, SourcesResponse, ChatRequest, ChatResponse } from '../types';

const API_BASE_URL = 'https://mackinac-research-api-production.up.railway.app';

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
}; 