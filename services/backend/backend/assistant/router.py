"""FastAPI router for the project-aware assistant."""
from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, HTTPException

from backend.assistant.models import (
    AssistantChatRequest,
    AssistantChatResponse,
    DocumentVersionListResponse,
    RestoreVersionResponse,
)
from backend.assistant.service import ProjectAssistantService

logger = logging.getLogger(__name__)


def build_assistant_router(service: ProjectAssistantService) -> APIRouter:
    router = APIRouter(prefix="/projects", tags=["project-assistant"])

    @router.post(
        "/{project_id}/assistant/chat",
        response_model=AssistantChatResponse,
    )
    def chat(project_id: str, body: AssistantChatRequest) -> AssistantChatResponse:
        if not body.message or not body.message.strip():
            raise HTTPException(status_code=400, detail="message is required")

        try:
            reply, action = service.chat(
                project_id=project_id,
                user_message=body.message.strip(),
                history=body.history,
                opened_document=body.opened_document,
                document_prompt_template_id=body.document_prompt_template_id,
            )
        except Exception:
            logger.exception("Project assistant chat failed")
            raise HTTPException(status_code=500, detail="Assistant failed to respond")

        conversation_id = body.conversation_id or f"asst_{uuid.uuid4().hex[:12]}"
        return AssistantChatResponse(
            conversation_id=conversation_id,
            reply=reply,
            action=action,
        )

    @router.get(
        "/documents/{document_id}/versions",
        response_model=DocumentVersionListResponse,
    )
    def list_versions(document_id: str) -> DocumentVersionListResponse:
        try:
            return service.list_versions(document_id)
        except Exception:
            logger.exception("Failed to list versions for %s", document_id)
            raise HTTPException(status_code=500, detail="Failed to load versions")

    @router.post(
        "/documents/{document_id}/versions/{version_id}/restore",
        response_model=RestoreVersionResponse,
    )
    def restore_version(document_id: str, version_id: str) -> RestoreVersionResponse:
        try:
            return service.restore_version(document_id=document_id, version_id=version_id)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception:
            logger.exception("Failed to restore version %s for %s", version_id, document_id)
            raise HTTPException(status_code=500, detail="Failed to restore version")

    return router
