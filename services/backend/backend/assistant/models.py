"""Pydantic models for the project-aware assistant."""
from __future__ import annotations

from typing import List, Literal, Optional, Union

from pydantic import BaseModel, Field


class OpenedDocumentContext(BaseModel):
    """Context about the document the user currently has open (if any)."""

    id: str
    title: str
    content: str = ""


class AssistantChatMessage(BaseModel):
    """A single message in the assistant conversation history."""

    role: Literal["user", "assistant"]
    content: str


class AssistantChatRequest(BaseModel):
    """Request body for POST /projects/{project_id}/assistant/chat."""

    user_id: str
    message: str
    conversation_id: Optional[str] = None
    document_prompt_template_id: Optional[str] = None
    opened_document: Optional[OpenedDocumentContext] = None
    history: List[AssistantChatMessage] = Field(default_factory=list)


class DocumentVersionRef(BaseModel):
    """Reference to a newly-created document version row."""

    id: str
    version_number: int
    created_at: str
    change_description: Optional[str] = None


class DocumentUpdateAction(BaseModel):
    """Action payload returned when the assistant auto-applied a document update."""

    type: Literal["document_update"] = "document_update"
    document_id: str
    updated_content: str
    change_summary: str
    word_count: int
    version: DocumentVersionRef


class TaskProposalAction(BaseModel):
    """Action payload returned when the assistant proposes a new task.

    The proposal is shown to the user inline in chat with Approve / Reject
    buttons. Nothing is persisted server-side — on Approve the frontend
    calls the existing POST /projects/{project_id}/tasks endpoint.

    The optional ``is_recurring`` / ``recurrence`` fields let the model
    pre-fill a schedule based on the user's request (e.g. "create a weekly
    research summary"). The user can still toggle/override these in the
    proposal card before approving.
    """

    type: Literal["task_proposal"] = "task_proposal"
    name: str
    task_type: Literal["document", "resource_finder"]
    prompt: str
    output_instructions: Optional[str] = None
    is_recurring: bool = False
    recurrence: Optional[Literal["daily", "weekly", "monthly"]] = None


class AssistantChatResponse(BaseModel):
    """Response body for assistant chat."""

    conversation_id: str
    reply: str
    action: Optional[Union[DocumentUpdateAction, TaskProposalAction]] = Field(
        default=None,
        discriminator="type",
    )


class DocumentVersionListItem(BaseModel):
    """Version entry for the history dropdown."""

    id: str
    version_number: int
    change_description: Optional[str] = None
    created_at: str
    is_current: bool = False


class DocumentVersionListResponse(BaseModel):
    document_id: str
    current_version_index: int
    versions: List[DocumentVersionListItem]


class RestoreVersionResponse(BaseModel):
    document_id: str
    restored_from_version_id: str
    new_version: DocumentVersionRef
    content: str
    word_count: int
