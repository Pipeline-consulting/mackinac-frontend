import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from supabase import Client

from backend.tasks.scheduling import compute_next_run_at

logger = logging.getLogger(__name__)


class TasksRepository:
    """Supabase-backed repository for tasks domain."""

    def __init__(self, supabase: Client):
        self.supabase = supabase

    def create_task(
        self,
        *,
        project_id: str,
        name: str,
        task_type: str,
        prompt: str,
        output_instructions: Optional[str],
        document_prompt_template_id: Optional[str],
        is_recurring: bool,
        recurrence: Optional[str],
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        now_dt = datetime.now(timezone.utc)
        now = now_dt.isoformat()
        next_run_at: Optional[str] = None
        if is_recurring and recurrence:
            next_run_at = compute_next_run_at(recurrence, now_dt).isoformat()
        payload = {
            "project_id": project_id,
            "user_id": user_id,
            "name": name,
            "type": task_type,
            "prompt": prompt,
            "output_instructions": output_instructions,
            "document_prompt_template_id": document_prompt_template_id,
            "status": "queued",
            "is_recurring": is_recurring,
            "recurrence": recurrence if is_recurring else None,
            "next_run_at": next_run_at,
            "last_run_at": None,
            "created_at": now,
            "updated_at": now,
        }
        response = self.supabase.from_("tasks").insert(payload).execute()
        return response.data[0]

    def list_tasks(
        self,
        *,
        project_id: str,
        limit: int = 25,
        offset: int = 0,
    ) -> Tuple[List[Dict[str, Any]], int]:
        """Return a page of tasks plus the total count for the project.

        Uses Supabase's count='exact' so we get the total in a single round-trip
        and avoid a second query for pagination math.
        """
        response = (
            self.supabase.from_("tasks")
            .select("*", count="exact")
            .eq("project_id", project_id)
            .order("created_at", desc=True)
            .range(offset, offset + max(limit, 1) - 1)
            .execute()
        )
        rows = response.data or []
        total = getattr(response, "count", None) or 0
        return rows, int(total)

    def get_task(self, *, project_id: str, task_id: str) -> Optional[Dict[str, Any]]:
        response = (
            self.supabase.from_("tasks")
            .select("*")
            .eq("project_id", project_id)
            .eq("id", task_id)
            .limit(1)
            .execute()
        )
        records = response.data or []
        return records[0] if records else None

    def update_task(
        self,
        *,
        project_id: str,
        task_id: str,
        updates: Dict[str, Any],
    ) -> Optional[Dict[str, Any]]:
        if not updates:
            return self.get_task(project_id=project_id, task_id=task_id)

        existing = self.get_task(project_id=project_id, task_id=task_id)
        if existing is None:
            return None

        payload = dict(updates)
        payload["updated_at"] = datetime.now(timezone.utc).isoformat()

        is_recurring_after = payload.get("is_recurring", existing.get("is_recurring"))
        recurrence_after = payload.get("recurrence", existing.get("recurrence"))
        recurrence_changed = (
            "is_recurring" in payload or "recurrence" in payload
        ) and (
            bool(is_recurring_after) != bool(existing.get("is_recurring"))
            or recurrence_after != existing.get("recurrence")
        )
        if "next_run_at" not in payload and recurrence_changed:
            if is_recurring_after and recurrence_after:
                payload["next_run_at"] = compute_next_run_at(
                    recurrence_after, datetime.now(timezone.utc)
                ).isoformat()
            else:
                payload["next_run_at"] = None

        self.supabase.from_("tasks").update(payload).eq("id", task_id).eq(
            "project_id", project_id
        ).execute()
        return self.get_task(project_id=project_id, task_id=task_id)

    def advance_next_run_at(self, *, task_id: str) -> Optional[str]:
        """Recompute and persist the next_run_at for a recurring task.

        No-op for non-recurring tasks. Returns the new ISO timestamp or None.
        """
        response = (
            self.supabase.from_("tasks")
            .select("id, is_recurring, recurrence")
            .eq("id", task_id)
            .limit(1)
            .execute()
        )
        rows = response.data or []
        if not rows:
            return None
        row = rows[0]
        if not row.get("is_recurring") or not row.get("recurrence"):
            return None

        next_dt = compute_next_run_at(row["recurrence"], datetime.now(timezone.utc))
        next_iso = next_dt.isoformat()
        self.supabase.from_("tasks").update(
            {
                "next_run_at": next_iso,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        ).eq("id", task_id).execute()
        return next_iso

    def claim_due_recurring_tasks(self, *, limit: int = 50) -> List[Dict[str, Any]]:
        """Atomically claim recurring tasks whose next_run_at is due.

        Delegates to the `claim_due_recurring_tasks` Postgres function which
        clears `next_run_at` on the claimed rows under a row-level lock so a
        concurrent scheduler tick cannot double-fire the same task.

        Returns a list of `{id, project_id, user_id, recurrence}` rows.
        """
        try:
            response = self.supabase.rpc(
                "claim_due_recurring_tasks", {"p_limit": int(limit)}
            ).execute()
            return list(response.data or [])
        except Exception as exc:
            logger.exception("claim_due_recurring_tasks RPC failed: %s", exc)
            return []

    def delete_task(self, *, project_id: str, task_id: str) -> bool:
        existing = self.get_task(project_id=project_id, task_id=task_id)
        if not existing:
            return False
        self.supabase.from_("tasks").delete().eq("id", task_id).eq(
            "project_id", project_id
        ).execute()
        return True

    def create_task_run(
        self, *, task_id: str, project_id: str, user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        payload = {
            "task_id": task_id,
            "project_id": project_id,
            "user_id": user_id,
            "status": "queued",
            "started_at": None,
            "finished_at": None,
            "error": None,
            "created_at": now,
            "updated_at": now,
        }
        response = self.supabase.from_("task_runs").insert(payload).execute()
        return response.data[0]

    def get_task_run(self, *, project_id: str, run_id: str) -> Optional[Dict[str, Any]]:
        response = (
            self.supabase.from_("task_runs")
            .select("*")
            .eq("project_id", project_id)
            .eq("id", run_id)
            .limit(1)
            .execute()
        )
        records = response.data or []
        return records[0] if records else None

    def mark_task_queued(self, *, task_id: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        self.supabase.from_("tasks").update(
            {"status": "queued", "updated_at": now, "last_run_at": now}
        ).eq("id", task_id).execute()

    def mark_task_running(self, *, task_id: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        self.supabase.from_("tasks").update(
            {"status": "running", "updated_at": now}
        ).eq("id", task_id).execute()

    def mark_task_completed(self, *, task_id: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        self.supabase.from_("tasks").update(
            {"status": "completed", "updated_at": now, "last_run_at": now}
        ).eq("id", task_id).execute()

    def mark_task_failed(self, *, task_id: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        self.supabase.from_("tasks").update(
            {"status": "failed", "updated_at": now, "last_run_at": now}
        ).eq("id", task_id).execute()

    def mark_run_running(self, *, run_id: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        self.supabase.from_("task_runs").update(
            {"status": "running", "started_at": now, "updated_at": now, "error": None}
        ).eq("id", run_id).execute()

    def mark_run_completed(self, *, run_id: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        self.supabase.from_("task_runs").update(
            {"status": "completed", "finished_at": now, "updated_at": now}
        ).eq("id", run_id).execute()

    def mark_run_failed(self, *, run_id: str, error: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        self.supabase.from_("task_runs").update(
            {"status": "failed", "finished_at": now, "updated_at": now, "error": error}
        ).eq("id", run_id).execute()

    def list_task_runs(self, *, project_id: str, task_id: str) -> List[Dict[str, Any]]:
        response = (
            self.supabase.from_("task_runs")
            .select("*")
            .eq("project_id", project_id)
            .eq("task_id", task_id)
            .order("created_at", desc=True)
            .execute()
        )
        return response.data or []

    def list_task_outcomes(self, *, project_id: str, task_id: str) -> List[Dict[str, Any]]:
        response = (
            self.supabase.from_("task_outcomes")
            .select("*")
            .eq("project_id", project_id)
            .eq("task_id", task_id)
            .order("created_at", desc=True)
            .execute()
        )
        return response.data or []

    def review_outcome(
        self,
        *,
        project_id: str,
        outcome_id: str,
        status: str,
        reviewed_by: Optional[str],
    ) -> Optional[Dict[str, Any]]:
        now = datetime.now(timezone.utc).isoformat()
        pending_response = (
            self.supabase.from_("task_outcomes")
            .select("*")
            .eq("id", outcome_id)
            .eq("project_id", project_id)
            .eq("status", "pending_approval")
            .limit(1)
            .execute()
        )
        pending_records = pending_response.data or []
        if not pending_records:
            return None

        self.supabase.from_("task_outcomes").update(
            {
                "status": status,
                "reviewed_by": reviewed_by,
                "reviewed_at": now,
                "updated_at": now,
            }
        ).eq("id", outcome_id).eq("project_id", project_id).execute()

        response = (
            self.supabase.from_("task_outcomes")
            .select("*")
            .eq("id", outcome_id)
            .eq("project_id", project_id)
            .limit(1)
            .execute()
        )
        records = response.data or []
        return records[0] if records else None

    def create_task_outcome(
        self,
        *,
        task_run_id: str,
        task_id: str,
        project_id: str,
        input_snapshot: Dict[str, Any],
        summary: str,
        document_payload: Optional[Dict[str, Any]] = None,
        resources_payload: Optional[List[Dict[str, Any]]] = None,
        citations: Optional[List[Dict[str, Any]]] = None,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        payload = {
            "task_run_id": task_run_id,
            "task_id": task_id,
            "project_id": project_id,
            "user_id": user_id,
            "input_snapshot": input_snapshot,
            "summary": summary,
            "document_payload": document_payload,
            "resources_payload": resources_payload,
            "citations": citations or [],
            "status": "pending_approval",
            "created_at": now,
            "updated_at": now,
        }
        response = self.supabase.from_("task_outcomes").insert(payload).execute()
        return response.data[0]

    def get_outcome(self, *, project_id: str, outcome_id: str) -> Optional[Dict[str, Any]]:
        response = (
            self.supabase.from_("task_outcomes")
            .select("*")
            .eq("id", outcome_id)
            .eq("project_id", project_id)
            .limit(1)
            .execute()
        )
        records = response.data or []
        return records[0] if records else None

