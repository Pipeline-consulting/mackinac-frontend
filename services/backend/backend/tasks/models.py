from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

TaskType = Literal["document", "resource_finder"]
TaskStatus = Literal["queued", "running", "completed", "failed"]
TaskOutcomeStatus = Literal["pending_approval", "approved", "rejected"]
TaskRecurrence = Literal["daily", "weekly", "monthly"]


class TaskRecord(BaseModel):
    """Persistent task definition for project task automation."""

    id: Optional[str] = None
    project_id: str
    name: str
    type: TaskType
    prompt: str
    output_instructions: Optional[str] = None
    document_prompt_template_id: Optional[str] = None
    status: TaskStatus = "queued"
    is_recurring: bool = False
    recurrence: Optional[TaskRecurrence] = None
    next_run_at: Optional[datetime] = None
    last_run_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class TaskRunRecord(BaseModel):
    """Execution record for a task run."""

    id: Optional[str] = None
    task_id: str
    project_id: str
    status: TaskStatus
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    error: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class TaskOutcomeRecord(BaseModel):
    """Outcome produced by a task run and reviewed by user."""

    id: Optional[str] = None
    task_run_id: str
    task_id: str
    project_id: str
    input_snapshot: Dict[str, Any]
    summary: str
    document_payload: Optional[Dict[str, Any]] = None
    resources_payload: Optional[List[Dict[str, Any]]] = None
    citations: List[Dict[str, Any]] = Field(default_factory=list)
    status: TaskOutcomeStatus = "pending_approval"
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class AssistantSessionRecord(BaseModel):
    """Context-aware assistant session keyed by user+project+opened_document."""

    id: Optional[str] = None
    user_id: str
    project_id: str
    opened_document_id: str
    conversation_id: Optional[str] = None
    context_pointer: Optional[Dict[str, Any]] = None
    last_active_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class TaskCreateRequest(BaseModel):
    """Create task request model."""

    name: str
    type: TaskType
    prompt: str
    output_instructions: Optional[str] = None
    document_prompt_template_id: Optional[str] = None
    is_recurring: bool = False
    recurrence: Optional[TaskRecurrence] = None


class TaskUpdateRequest(BaseModel):
    """Partial task update model."""

    name: Optional[str] = None
    prompt: Optional[str] = None
    status: Optional[TaskStatus] = None
    is_recurring: Optional[bool] = None
    recurrence: Optional[TaskRecurrence] = None
    next_run_at: Optional[datetime] = None


class TaskListResponse(BaseModel):
    """Paginated list response for project tasks."""

    tasks: List[TaskRecord]
    total_count: int
    limit: int = 25
    offset: int = 0


class TaskRunListResponse(BaseModel):
    """List response for task runs."""

    runs: List[TaskRunRecord]
    total_count: int


class TaskOutcomeListResponse(BaseModel):
    """List response for task outcomes."""

    outcomes: List[TaskOutcomeRecord]
    total_count: int


class OutcomeReviewRequest(BaseModel):
    """Approve/reject request payload for task outcomes."""

    reviewed_by: Optional[str] = None

