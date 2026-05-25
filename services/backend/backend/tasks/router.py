import logging
import os
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Query

from backend.document_generator import DocumentGenerator
from backend.document_prompt_manager import DocumentPromptManager
from backend.tasks.models import (
    OutcomeReviewRequest,
    TaskCreateRequest,
    TaskListResponse,
    TaskOutcomeListResponse,
    TaskOutcomeRecord,
    TaskRecord,
    TaskRunListResponse,
    TaskRunRecord,
    TaskUpdateRequest,
)
from backend.tasks.repository import TasksRepository

logger = logging.getLogger(__name__)
MAX_OUTPUT_INSTRUCTIONS_CHARS = 6000


def _clamp_output_instructions(instructions: str) -> str:
    normalized = (instructions or "").strip()
    if len(normalized) <= MAX_OUTPUT_INSTRUCTIONS_CHARS:
        return normalized
    return normalized[:MAX_OUTPUT_INSTRUCTIONS_CHARS].rstrip() + "\n[... truncated ...]"


def _serialize_task(row: dict) -> TaskRecord:
    return TaskRecord(
        id=row.get("id"),
        project_id=row.get("project_id"),
        name=row.get("name"),
        type=row.get("type"),
        prompt=row.get("prompt"),
        output_instructions=row.get("output_instructions"),
        document_prompt_template_id=row.get("document_prompt_template_id"),
        status=row.get("status", "queued"),
        is_recurring=row.get("is_recurring", False),
        recurrence=row.get("recurrence"),
        next_run_at=row.get("next_run_at"),
        last_run_at=row.get("last_run_at"),
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
    )


def _serialize_task_run(row: dict) -> TaskRunRecord:
    return TaskRunRecord(
        id=row.get("id"),
        task_id=row.get("task_id"),
        project_id=row.get("project_id"),
        status=row.get("status", "queued"),
        started_at=row.get("started_at"),
        finished_at=row.get("finished_at"),
        error=row.get("error"),
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
    )


def _serialize_task_outcome(row: dict) -> TaskOutcomeRecord:
    return TaskOutcomeRecord(
        id=row.get("id"),
        task_run_id=row.get("task_run_id"),
        task_id=row.get("task_id"),
        project_id=row.get("project_id"),
        input_snapshot=row.get("input_snapshot", {}),
        summary=row.get("summary", ""),
        document_payload=row.get("document_payload"),
        resources_payload=row.get("resources_payload"),
        citations=row.get("citations", []),
        status=row.get("status", "pending_approval"),
        reviewed_by=row.get("reviewed_by"),
        reviewed_at=row.get("reviewed_at"),
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
    )


def build_tasks_router(repository: TasksRepository, execution_service=None) -> APIRouter:
    """Build the tasks API router bound to Supabase repository."""
    router = APIRouter(prefix="/projects/{project_id}", tags=["tasks"])
    try:
        document_prompt_manager: Optional[DocumentPromptManager] = DocumentPromptManager()
    except Exception as exc:
        logger.warning("DocumentPromptManager unavailable in tasks router: %s", exc)
        document_prompt_manager = None

    def resolve_output_instructions(request: TaskCreateRequest) -> tuple[Optional[str], Optional[str]]:
        # Resource-finder tasks don't need document styling.
        if request.type != "document":
            return (
                (request.output_instructions or "").strip() or None,
                (request.document_prompt_template_id or "").strip() or None,
            )

        if request.output_instructions and request.output_instructions.strip():
            return (
                _clamp_output_instructions(request.output_instructions),
                (request.document_prompt_template_id or "").strip() or None,
            )

        requested_template_id = (request.document_prompt_template_id or "").strip() or None
        if document_prompt_manager and requested_template_id:
            selected = document_prompt_manager.get_prompt_template(requested_template_id)
            if selected and selected.instructions:
                return _clamp_output_instructions(selected.instructions), selected.id
            logger.warning(
                "Unknown document_prompt_template_id=%s; falling back to active/default",
                requested_template_id,
            )

        if document_prompt_manager:
            active = document_prompt_manager.get_active_prompt_template()
            if active and active.instructions:
                return _clamp_output_instructions(active.instructions), active.id

        return _clamp_output_instructions(DocumentGenerator.DEFAULT_AGENT_INSTRUCTIONS), None

    @router.post("/tasks", response_model=TaskRecord)
    async def create_task(project_id: str, request: TaskCreateRequest) -> TaskRecord:
        if request.is_recurring and not request.recurrence:
            raise HTTPException(
                status_code=422, detail="recurrence is required when is_recurring is true"
            )

        resolved_output_instructions, resolved_template_id = resolve_output_instructions(request)

        row = repository.create_task(
            project_id=project_id,
            name=request.name.strip(),
            task_type=request.type,
            prompt=request.prompt.strip(),
            output_instructions=resolved_output_instructions,
            document_prompt_template_id=resolved_template_id,
            is_recurring=request.is_recurring,
            recurrence=request.recurrence,
            user_id=None,
        )
        return _serialize_task(row)

    @router.get("/tasks", response_model=TaskListResponse)
    async def list_tasks(
        project_id: str,
        limit: int = Query(25, ge=1, le=100),
        offset: int = Query(0, ge=0),
    ) -> TaskListResponse:
        rows, total = repository.list_tasks(
            project_id=project_id, limit=limit, offset=offset
        )
        tasks = [_serialize_task(row) for row in rows]
        return TaskListResponse(
            tasks=tasks,
            total_count=total,
            limit=limit,
            offset=offset,
        )

    @router.get("/tasks/{task_id}", response_model=TaskRecord)
    async def get_task(project_id: str, task_id: str) -> TaskRecord:
        row = repository.get_task(project_id=project_id, task_id=task_id)
        if not row:
            raise HTTPException(status_code=404, detail="Task not found")
        return _serialize_task(row)

    @router.put("/tasks/{task_id}", response_model=TaskRecord)
    async def update_task(
        project_id: str, task_id: str, request: TaskUpdateRequest
    ) -> TaskRecord:
        existing = repository.get_task(project_id=project_id, task_id=task_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Task not found")

        updates = request.model_dump(exclude_unset=True)
        if "name" in updates and isinstance(updates["name"], str):
            updates["name"] = updates["name"].strip()
        if "prompt" in updates and isinstance(updates["prompt"], str):
            updates["prompt"] = updates["prompt"].strip()

        is_recurring_after = updates.get("is_recurring", existing.get("is_recurring"))
        recurrence_after = updates.get("recurrence", existing.get("recurrence"))
        if is_recurring_after and not recurrence_after:
            raise HTTPException(
                status_code=422, detail="recurrence is required when is_recurring is true"
            )
        if "is_recurring" in updates and not updates["is_recurring"]:
            updates["recurrence"] = None

        updated = repository.update_task(
            project_id=project_id, task_id=task_id, updates=updates
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Task not found")
        return _serialize_task(updated)

    @router.delete("/tasks/{task_id}")
    async def delete_task(project_id: str, task_id: str) -> dict:
        deleted = repository.delete_task(project_id=project_id, task_id=task_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Task not found")
        return {"deleted": True, "task_id": task_id}

    @router.post("/tasks/{task_id}/run", response_model=TaskRunRecord)
    async def run_task(
        project_id: str, task_id: str, background_tasks: BackgroundTasks
    ) -> TaskRunRecord:
        task = repository.get_task(project_id=project_id, task_id=task_id)
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        run_row = repository.create_task_run(
            task_id=task_id, project_id=project_id, user_id=task.get("user_id")
        )
        repository.mark_task_queued(task_id=task_id)
        if execution_service:
            background_tasks.add_task(
                execution_service.execute_task_run,
                run_row.get("id"),
                task_id,
                project_id,
            )
        return _serialize_task_run(run_row)

    @router.get("/tasks/{task_id}/runs", response_model=TaskRunListResponse)
    async def list_task_runs(project_id: str, task_id: str) -> TaskRunListResponse:
        task = repository.get_task(project_id=project_id, task_id=task_id)
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        rows = repository.list_task_runs(project_id=project_id, task_id=task_id)
        runs = [_serialize_task_run(row) for row in rows]
        return TaskRunListResponse(runs=runs, total_count=len(runs))

    @router.get("/tasks/{task_id}/outcomes", response_model=TaskOutcomeListResponse)
    async def list_task_outcomes(project_id: str, task_id: str) -> TaskOutcomeListResponse:
        task = repository.get_task(project_id=project_id, task_id=task_id)
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        rows = repository.list_task_outcomes(project_id=project_id, task_id=task_id)
        outcomes = [_serialize_task_outcome(row) for row in rows]
        return TaskOutcomeListResponse(outcomes=outcomes, total_count=len(outcomes))

    @router.post("/outcomes/{outcome_id}/approve", response_model=TaskOutcomeRecord)
    async def approve_outcome(
        project_id: str, outcome_id: str, request: OutcomeReviewRequest
    ) -> TaskOutcomeRecord:
        updated = repository.review_outcome(
            project_id=project_id,
            outcome_id=outcome_id,
            status="approved",
            reviewed_by=request.reviewed_by,
        )
        if not updated:
            existing = repository.get_outcome(project_id=project_id, outcome_id=outcome_id)
            if not existing:
                raise HTTPException(status_code=404, detail="Outcome not found")
            raise HTTPException(status_code=409, detail="Outcome is not pending approval")
        return _serialize_task_outcome(updated)

    @router.post("/outcomes/{outcome_id}/reject", response_model=TaskOutcomeRecord)
    async def reject_outcome(
        project_id: str, outcome_id: str, request: OutcomeReviewRequest
    ) -> TaskOutcomeRecord:
        updated = repository.review_outcome(
            project_id=project_id,
            outcome_id=outcome_id,
            status="rejected",
            reviewed_by=request.reviewed_by,
        )
        if not updated:
            existing = repository.get_outcome(project_id=project_id, outcome_id=outcome_id)
            if not existing:
                raise HTTPException(status_code=404, detail="Outcome not found")
            raise HTTPException(status_code=409, detail="Outcome is not pending approval")
        return _serialize_task_outcome(updated)

    return router


def build_internal_tasks_router(
    repository: TasksRepository, execution_service=None
) -> APIRouter:
    """Scheduler-only router, mounted outside the /projects prefix.

    Exposes `POST /internal/tasks/due/run`, which the Supabase pg_cron job
    hits every 30 minutes to fan out due recurring tasks into `task_runs`.

    The endpoint is protected by a shared secret read from the env var
    `TASKS_SCHEDULER_SECRET`. If that variable is unset, the endpoint
    refuses all traffic so a misconfigured deploy cannot accidentally
    expose task execution publicly.
    """
    router = APIRouter(prefix="/internal", tags=["tasks-scheduler"])

    @router.post("/tasks/due/run")
    async def run_due_tasks(
        background_tasks: BackgroundTasks,
        x_scheduler_secret: Optional[str] = Header(None, alias="X-Scheduler-Secret"),
    ) -> dict:
        expected = os.getenv("TASKS_SCHEDULER_SECRET", "").strip()
        provided = (x_scheduler_secret or "").strip()
        if not expected or provided != expected:
            raise HTTPException(status_code=401, detail="Invalid scheduler secret")

        claimed = repository.claim_due_recurring_tasks(limit=50)
        fired: List[str] = []
        for task in claimed:
            task_id = task.get("id")
            project_id = task.get("project_id")
            if not task_id or not project_id:
                continue
            try:
                run_row = repository.create_task_run(
                    task_id=task_id,
                    project_id=project_id,
                    user_id=task.get("user_id"),
                )
                repository.mark_task_queued(task_id=task_id)
                if execution_service:
                    background_tasks.add_task(
                        execution_service.execute_task_run,
                        run_row.get("id"),
                        task_id,
                        project_id,
                    )
                fired.append(task_id)
            except Exception as exc:
                logger.exception(
                    "Failed to fan out due task %s for project %s: %s",
                    task_id,
                    project_id,
                    exc,
                )

        return {"fired": len(fired), "task_ids": fired}

    return router

