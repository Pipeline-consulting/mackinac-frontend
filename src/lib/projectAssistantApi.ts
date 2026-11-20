import { env } from "./env";
import { researchFetch } from "./apiAuth";

const API_BASE_URL =
  env.VITE_API_BASE_URL || "https://mackinac-backend-production.up.railway.app";

export interface AssistantChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface OpenedDocumentContext {
  id: string;
  title: string;
  content: string;
}

export interface AssistantChatRequest {
  user_id: string;
  message: string;
  conversation_id?: string;
  document_prompt_template_id?: string;
  opened_document?: OpenedDocumentContext;
  history?: AssistantChatMessage[];
}

export interface DocumentVersionRef {
  id: string;
  version_number: number;
  created_at: string;
  change_description?: string | null;
}

export interface DocumentUpdateAction {
  type: "document_update";
  document_id: string;
  updated_content: string;
  change_summary: string;
  word_count: number;
  version: DocumentVersionRef;
}

export interface TaskProposalAction {
  type: "task_proposal";
  name: string;
  task_type: "document" | "resource_finder";
  prompt: string;
  output_instructions?: string | null;
  is_recurring?: boolean;
  recurrence?: "daily" | "weekly" | "monthly" | null;
}

export type AssistantChatAction = DocumentUpdateAction | TaskProposalAction;

export interface AssistantChatResponse {
  conversation_id: string;
  reply: string;
  action: AssistantChatAction | null;
}

export interface DocumentVersionListItem {
  id: string;
  version_number: number;
  change_description?: string | null;
  created_at: string;
  is_current: boolean;
}

export interface DocumentVersionListResponse {
  document_id: string;
  current_version_index: number;
  versions: DocumentVersionListItem[];
}

export interface RestoreVersionResponse {
  document_id: string;
  restored_from_version_id: string;
  new_version: DocumentVersionRef;
  content: string;
  word_count: number;
}

async function handleJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Assistant request failed (${response.status}): ${text}`);
  }
  return (await response.json()) as T;
}

export const projectAssistantApi = {
  async chat(projectId: string, body: AssistantChatRequest): Promise<AssistantChatResponse> {
    const res = await researchFetch(
      `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/assistant/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    return handleJson<AssistantChatResponse>(res);
  },

  async listVersions(documentId: string): Promise<DocumentVersionListResponse> {
    const res = await researchFetch(
      `${API_BASE_URL}/projects/documents/${encodeURIComponent(documentId)}/versions`,
    );
    return handleJson<DocumentVersionListResponse>(res);
  },

  async restoreVersion(
    documentId: string,
    versionId: string,
  ): Promise<RestoreVersionResponse> {
    const res = await researchFetch(
      `${API_BASE_URL}/projects/documents/${encodeURIComponent(
        documentId,
      )}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: "POST" },
    );
    return handleJson<RestoreVersionResponse>(res);
  },
};
