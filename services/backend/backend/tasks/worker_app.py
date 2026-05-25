import logging
import os
from typing import Optional

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException
from pydantic import BaseModel
from supabase import create_client

from backend.document_generator import DocumentGenerator
from backend.tasks.executor import TaskExecutionService
from backend.tasks.repository import TasksRepository

logger = logging.getLogger(__name__)

load_dotenv()

app = FastAPI(title="Mackinac Tasks Worker", version="1.0.0")


class ExecuteRunRequest(BaseModel):
    run_id: str
    task_id: str
    project_id: str


class ExecuteRunResponse(BaseModel):
    accepted: bool
    run_id: str


supabase_url = os.getenv("SUPABASE_URL")
supabase_key = os.getenv("SUPABASE_KEY")

if not supabase_url or not supabase_key:
    logger.warning("SUPABASE_URL/SUPABASE_KEY missing; worker cannot execute task runs")
    tasks_repository: Optional[TasksRepository] = None
    task_execution_service: Optional[TaskExecutionService] = None
else:
    supabase_client = create_client(supabase_url, supabase_key)
    tasks_repository = TasksRepository(supabase=supabase_client)

    try:
        document_generator = DocumentGenerator()
    except Exception as exc:
        logger.warning("DocumentGenerator unavailable in worker, continuing without it: %s", exc)
        document_generator = None

    task_execution_service = TaskExecutionService(
        repository=tasks_repository, document_generator=document_generator
    )


@app.get("/worker/health")
async def health() -> dict:
    return {"ok": True, "service": "tasks-worker"}


@app.post("/worker/task-runs/execute", response_model=ExecuteRunResponse)
async def execute_task_run(request: ExecuteRunRequest, background_tasks: BackgroundTasks):
    if not task_execution_service:
        raise HTTPException(status_code=503, detail="Task worker is not configured")

    background_tasks.add_task(
        task_execution_service.execute_task_run,
        request.run_id,
        request.task_id,
        request.project_id,
    )
    return ExecuteRunResponse(accepted=True, run_id=request.run_id)

