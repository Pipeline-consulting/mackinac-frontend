/**
 * Typed client for the tasks domain exposed by Mackinac-Research-API.
 *
 * Endpoints are mounted under `/projects/{project_id}` in
 * `backend/tasks/router.py` and backed by Supabase.
 */

import { env } from './env';
import { researchFetch } from './apiAuth';

const API_BASE_URL =
  env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';

export type TaskType = 'document' | 'resource_finder';
export type TaskStatus = 'queued' | 'running' | 'completed' | 'failed';
export type TaskOutcomeStatus = 'pending_approval' | 'approved' | 'rejected';
export type TaskRecurrence = 'daily' | 'weekly' | 'monthly';

export interface TaskRecord {
  id: string;
  project_id: string;
  name: string;
  type: TaskType;
  prompt: string;
  output_instructions: string | null;
  document_prompt_template_id: string | null;
  status: TaskStatus;
  is_recurring: boolean;
  recurrence: TaskRecurrence | null;
  next_run_at: string | null;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskRunRecord {
  id: string;
  task_id: string;
  project_id: string;
  status: TaskStatus;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskOutcomeResource {
  title: string;
  url: string;
  description?: string;
  status?: 'pending' | 'approved' | 'rejected';
  /** Snapshot id once the task has pre-archived this link. */
  archiveId?: string;
  /** Progress of the background pre-archive for this link. */
  archiveStatus?: 'pending' | 'success' | 'failed';
}

export interface TaskOutcomeDocument {
  title: string;
  content: string;
}

export interface TaskOutcomeCitation {
  title: string;
  url: string;
}

export interface TaskOutcomeRecord {
  id: string;
  task_run_id: string;
  task_id: string;
  project_id: string;
  input_snapshot: Record<string, unknown>;
  summary: string;
  document_payload: TaskOutcomeDocument | null;
  resources_payload: TaskOutcomeResource[] | null;
  citations: TaskOutcomeCitation[];
  status: TaskOutcomeStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskListResponse {
  tasks: TaskRecord[];
  total_count: number;
  limit: number;
  offset: number;
}

export interface ListTasksOptions {
  limit?: number;
  offset?: number;
}

export interface TaskRunListResponse {
  runs: TaskRunRecord[];
  total_count: number;
}

export interface TaskOutcomeListResponse {
  outcomes: TaskOutcomeRecord[];
  total_count: number;
}

export interface CreateTaskInput {
  name: string;
  type: TaskType;
  prompt: string;
  output_instructions?: string | null;
  document_prompt_template_id?: string | null;
  is_recurring?: boolean;
  recurrence?: TaskRecurrence | null;
  auto_run?: boolean;
}

export interface UpdateTaskInput {
  name?: string;
  prompt?: string;
  status?: TaskStatus;
  is_recurring?: boolean;
  recurrence?: TaskRecurrence | null;
  next_run_at?: string | null;
}

async function handleJson<T>(response: Response, context: string): Promise<T> {
  if (!response.ok) {
    let detail: string | undefined;
    try {
      const body = await response.json();
      detail = typeof body?.detail === 'string' ? body.detail : JSON.stringify(body);
    } catch {
      detail = await response.text().catch(() => undefined);
    }
    throw new Error(detail || `${context} failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export const tasksApi = {
  async listTasks(
    projectId: string,
    options: ListTasksOptions = {},
  ): Promise<TaskListResponse> {
    const params = new URLSearchParams();
    if (options.limit !== undefined) params.set('limit', String(options.limit));
    if (options.offset !== undefined) params.set('offset', String(options.offset));
    const qs = params.toString();
    const url = qs
      ? `${API_BASE_URL}/projects/${projectId}/tasks?${qs}`
      : `${API_BASE_URL}/projects/${projectId}/tasks`;
    const response = await researchFetch(url, {
      headers: { accept: 'application/json' },
    });
    const data = await handleJson<TaskListResponse>(response, 'List tasks');
    return {
      tasks: data.tasks || [],
      total_count: data.total_count ?? (data.tasks?.length || 0),
      limit: data.limit ?? options.limit ?? 25,
      offset: data.offset ?? options.offset ?? 0,
    };
  },

  async getTask(projectId: string, taskId: string): Promise<TaskRecord> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/tasks/${taskId}`,
      { headers: { accept: 'application/json' } }
    );
    return handleJson<TaskRecord>(response, 'Get task');
  },

  async createTask(projectId: string, input: CreateTaskInput): Promise<TaskRecord> {
    const response = await researchFetch(`${API_BASE_URL}/projects/${projectId}/tasks`, {
      method: 'POST',
      headers: { accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        type: input.type,
        prompt: input.prompt,
        output_instructions: input.output_instructions ?? null,
        document_prompt_template_id: input.document_prompt_template_id ?? null,
        is_recurring: Boolean(input.is_recurring),
        recurrence: input.is_recurring ? input.recurrence ?? null : null,
        ...(input.auto_run ? { auto_run: true } : {}),
      }),
    });
    return handleJson<TaskRecord>(response, 'Create task');
  },

  async updateTask(
    projectId: string,
    taskId: string,
    input: UpdateTaskInput
  ): Promise<TaskRecord> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/tasks/${taskId}`,
      {
        method: 'PUT',
        headers: { accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    return handleJson<TaskRecord>(response, 'Update task');
  },

  async deleteTask(projectId: string, taskId: string): Promise<void> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/tasks/${taskId}`,
      { method: 'DELETE', headers: { accept: 'application/json' } }
    );
    if (!response.ok) {
      await handleJson(response, 'Delete task');
    }
  },

  async runTask(projectId: string, taskId: string): Promise<TaskRunRecord> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/tasks/${taskId}/run`,
      { method: 'POST', headers: { accept: 'application/json' } }
    );
    return handleJson<TaskRunRecord>(response, 'Run task');
  },

  async listTaskRuns(projectId: string, taskId: string): Promise<TaskRunRecord[]> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/tasks/${taskId}/runs`,
      { headers: { accept: 'application/json' } }
    );
    const data = await handleJson<TaskRunListResponse>(response, 'List runs');
    return data.runs || [];
  },

  async listTaskOutcomes(
    projectId: string,
    taskId: string
  ): Promise<TaskOutcomeRecord[]> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/tasks/${taskId}/outcomes`,
      { headers: { accept: 'application/json' } }
    );
    const data = await handleJson<TaskOutcomeListResponse>(
      response,
      'List outcomes'
    );
    return data.outcomes || [];
  },

  async approveOutcome(
    projectId: string,
    outcomeId: string,
    reviewedBy?: string
  ): Promise<TaskOutcomeRecord> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/outcomes/${outcomeId}/approve`,
      {
        method: 'POST',
        headers: { accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewed_by: reviewedBy ?? null }),
      }
    );
    return handleJson<TaskOutcomeRecord>(response, 'Approve outcome');
  },

  async rejectOutcome(
    projectId: string,
    outcomeId: string,
    reviewedBy?: string
  ): Promise<TaskOutcomeRecord> {
    const response = await researchFetch(
      `${API_BASE_URL}/projects/${projectId}/outcomes/${outcomeId}/reject`,
      {
        method: 'POST',
        headers: { accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewed_by: reviewedBy ?? null }),
      }
    );
    return handleJson<TaskOutcomeRecord>(response, 'Reject outcome');
  },
};

export function isTaskInFlight(task: Pick<TaskRecord, 'status'>): boolean {
  return task.status === 'queued' || task.status === 'running';
}
