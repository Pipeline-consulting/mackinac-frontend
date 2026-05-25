import logging
import os
from typing import Optional

import httpx

from backend.tasks.repository import TasksRepository

logger = logging.getLogger(__name__)


class TaskWorkerDispatcher:
    """
    Dispatches task runs to a dedicated worker service.
    """

    def __init__(
        self,
        *,
        repository: TasksRepository,
        worker_url: Optional[str] = None,
    ):
        self.repository = repository
        self.worker_url = (worker_url or os.getenv("TASKS_WORKER_URL", "")).strip()

    def execute_task_run(self, run_id: str, task_id: str, project_id: str) -> None:
        if not self.worker_url:
            self._mark_dispatch_failed(
                run_id=run_id,
                task_id=task_id,
                reason="TASKS_WORKER_URL is not configured",
            )
            return

        try:
            self._dispatch_to_worker(run_id=run_id, task_id=task_id, project_id=project_id)
            return
        except Exception as exc:
            logger.exception(
                "Failed to dispatch run %s to worker at %s: %s",
                run_id,
                self.worker_url,
                exc,
            )
            self._mark_dispatch_failed(
                run_id=run_id,
                task_id=task_id,
                reason=f"Worker dispatch failed: {exc}",
            )

    def _dispatch_to_worker(self, *, run_id: str, task_id: str, project_id: str) -> None:
        endpoint = f"{self.worker_url.rstrip('/')}/worker/task-runs/execute"
        payload = {"run_id": run_id, "task_id": task_id, "project_id": project_id}
        with httpx.Client(timeout=httpx.Timeout(10.0, connect=3.0)) as client:
            response = client.post(endpoint, json=payload)
            response.raise_for_status()

    def _mark_dispatch_failed(self, *, run_id: str, task_id: str, reason: str) -> None:
        self.repository.mark_run_failed(run_id=run_id, error=reason)
        self.repository.mark_task_failed(task_id=task_id)
        try:
            self.repository.advance_next_run_at(task_id=task_id)
        except Exception:
            logger.exception(
                "Failed to advance next_run_at after dispatch failure for task %s",
                task_id,
            )

