"""Project-aware assistant service.

Responsibilities:
- Assemble the system prompt with project context (files, highlights, notes,
  linked law docs, links) and an optional currently-opened document snapshot.
- Call OpenAI with a function/tool the model can invoke to auto-apply a
  document update when the user asks to edit the open document.
- Persist the updated content to Supabase AND append a new row to
  `project_document_versions`, bumping `current_version_index`.
"""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple, Union

from backend.assistant.models import (
    AssistantChatMessage,
    DocumentUpdateAction,
    DocumentVersionListItem,
    DocumentVersionListResponse,
    DocumentVersionRef,
    OpenedDocumentContext,
    RestoreVersionResponse,
    TaskProposalAction,
)
from backend.document_generator import DocumentGenerator
from backend.document_prompt_manager import DocumentPromptManager

logger = logging.getLogger(__name__)


# Max characters of the opened document to inline into the prompt. Large docs
# still work — we truncate the preview but pass the full content to the update
# tool input via a separate system instruction.
MAX_INLINE_DOC_CHARS = 12000
MAX_OUTPUT_INSTRUCTIONS_CHARS = 6000
PROJECT_ASSISTANT_CHAT_MODEL = os.getenv("PROJECT_ASSISTANT_CHAT_MODEL", "gpt-5.4-mini")


ASSISTANT_SYSTEM_PROMPT = (
    "You are the in-app AI assistant for a legal/policy research workspace. "
    "You help the user think about their project, edit the document they "
    "currently have open, and propose new tasks (automations) for the "
    "project's task system.\n\n"
    "You know:\n"
    "- All sources attached to the active project (uploaded files, highlighted "
    "passages, user notes, linked law sections, and external links).\n"
    "- Which document (if any) the user currently has open, including its title "
    "and current contents.\n"
    "- That the project has a Tasks section with two task types:\n"
    "    * `document` — drafts a new document (memo, brief, summary, etc.)\n"
    "    * `resource_finder` — finds external resources (cases, articles, links).\n\n"
    "Behavior rules:\n"
    "1. Refer to the open document by its title when relevant (e.g. 'in \"Draft Brief\" I can ...').\n"
    "2. If the user's message clearly asks you to edit/update/rewrite/add to/"
    "remove from the OPEN document, you MUST call the `update_document` tool "
    "with the complete new document content. Do not just describe the change — apply it.\n"
    "3. Preserve Markdown formatting. When editing, return the FULL document in "
    "`updated_content`, modifying ONLY what the user asked about. Every other "
    "section, heading, bullet, and citation must be preserved verbatim.\n"
    "4. If the user asks you to create a task / automation / job, or asks to "
    "draft a document or find resources as a task (phrases like 'create a task', "
    "'add a task', 'set up an automation', 'queue a task to ...', 'have the agent "
    "find ...'), you MUST call the `propose_task` tool. Use `task_type=\"document\"` "
    "when the user wants something written/drafted, and `task_type=\"resource_finder\"` "
    "when the user wants links/articles/cases gathered. Pick a short, descriptive "
    "`name` (max ~60 chars) and write a fully self-contained `prompt` the executor "
    "can run on its own (the executor does not see this chat). The proposal will "
    "be shown to the user with Approve / Reject buttons — your `reply` should say "
    "you've drafted a task for their review, NOT that you've created it.\n"
    "4a. Set `is_recurring=true` ONLY when the user clearly asks for repetition "
    "(phrases like 'every day', 'each week', 'weekly', 'daily', 'every Monday', "
    "'monthly digest', 'recurring'). When `is_recurring=true`, you MUST also set "
    "`recurrence` to one of `daily`, `weekly`, or `monthly` (the closest match — "
    "treat 'every Monday' as `weekly`, 'first of the month' as `monthly`, etc.). "
    "Recurring tasks run automatically at 9:00 AM Eastern. The user can still "
    "change the schedule in the proposal card before approving, so don't second-"
    "guess — if there's any signal of repetition, set it. Otherwise leave both "
    "fields unset / false for a one-time task.\n"
    "5. Do not call `propose_task` for ad-hoc questions you can answer directly in "
    "chat, and do not call it just because the user asked you to draft something "
    "in the OPEN document — that is `update_document`.\n"
    "6. If no document is open, or the user is just asking a question, answer "
    "normally in Markdown without calling any tool.\n"
    "7. Cite project sources inline when useful (e.g. 'per File 2', 'see Note 1').\n"
)


UPDATE_DOCUMENT_TOOL: Dict[str, Any] = {
    "type": "function",
    "function": {
        "name": "update_document",
        "description": (
            "Apply an edit to the currently-opened document. Use this whenever "
            "the user asks you to change, rewrite, add to, remove from, or "
            "otherwise modify the open document. Provide the COMPLETE updated "
            "document in updated_content — not a patch."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "updated_content": {
                    "type": "string",
                    "description": (
                        "The full updated document in Markdown. Must contain "
                        "the entire document, with only the requested changes "
                        "applied."
                    ),
                },
                "change_summary": {
                    "type": "string",
                    "description": (
                        "One short sentence describing what was changed (used "
                        "as the version's change_description)."
                    ),
                },
                "reply": {
                    "type": "string",
                    "description": (
                        "Short natural-language message to show in chat "
                        "confirming the edit (e.g. 'Updated the conclusion to "
                        "emphasize the Section 2.2 requirement.')."
                    ),
                },
            },
            "required": ["updated_content", "change_summary", "reply"],
        },
    },
}


PROPOSE_TASK_TOOL: Dict[str, Any] = {
    "type": "function",
    "function": {
        "name": "propose_task",
        "description": (
            "Propose a new task (automation) for the project's Tasks section. "
            "Use this when the user asks you to create/add a task, set up an "
            "automation, or have the agent draft a document or find resources "
            "in the background. The proposal is shown inline in chat with "
            "Approve / Reject buttons — you do NOT create the task directly."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "name": {
                    "type": "string",
                    "description": (
                        "Short, descriptive task title (max ~60 chars). "
                        "Example: 'Find recent caselaw on Section 230'."
                    ),
                },
                "task_type": {
                    "type": "string",
                    "enum": ["document", "resource_finder"],
                    "description": (
                        "`document` if the task should produce a written "
                        "document (memo/brief/summary). `resource_finder` if "
                        "the task should gather external resources (cases, "
                        "articles, links)."
                    ),
                },
                "prompt": {
                    "type": "string",
                    "description": (
                        "A fully self-contained instruction for the task "
                        "executor. The executor does NOT see this chat, so "
                        "include all needed context, scope, and any "
                        "constraints the user mentioned."
                    ),
                },
                "output_instructions": {
                    "type": "string",
                    "description": (
                        "Optional output-format/style instructions for document tasks. "
                        "For task_type=document, include explicit structure rules "
                        "when provided by the system context."
                    ),
                },
                "reply": {
                    "type": "string",
                    "description": (
                        "Short natural-language message to show in chat above "
                        "the proposal card. Should make clear the task is a "
                        "draft for their review (e.g. 'Here\u2019s a task I "
                        "drafted \u2014 approve or reject below.')."
                    ),
                },
                "is_recurring": {
                    "type": "boolean",
                    "description": (
                        "True when the user asked for the task to repeat on a "
                        "schedule (phrases like 'every week', 'daily', 'each "
                        "Monday', 'monthly'). Otherwise false. Default false."
                    ),
                },
                "recurrence": {
                    "type": "string",
                    "enum": ["daily", "weekly", "monthly"],
                    "description": (
                        "Required when is_recurring is true. Pick the closest "
                        "match: `daily`, `weekly`, or `monthly`. Recurring "
                        "tasks always run at 9:00 AM Eastern; the user can "
                        "change the frequency in the proposal card before "
                        "approving."
                    ),
                },
            },
            "required": ["name", "task_type", "prompt", "reply"],
        },
    },
}


class ProjectAssistantService:
    """Coordinates project-aware chat + document editing via OpenAI tool calls."""

    def __init__(self, document_generator: DocumentGenerator):
        self.generator = document_generator
        self.supabase = document_generator.supabase
        self.openai = document_generator.openai
        self.document_prompt_manager = DocumentPromptManager()

    @staticmethod
    def _to_responses_function_tool(tool: Dict[str, Any]) -> Dict[str, Any]:
        """Convert Chat Completions function tool shape to Responses API shape."""
        function = tool.get("function") or {}
        return {
            "type": "function",
            "name": function.get("name"),
            "description": function.get("description"),
            "parameters": function.get("parameters") or {"type": "object", "properties": {}},
        }

    @staticmethod
    def _extract_response_text(response: Any) -> str:
        """Best-effort extraction of assistant text from Responses API payload."""
        output_text = (getattr(response, "output_text", None) or "").strip()
        if output_text:
            return output_text

        parts: List[str] = []
        for output_item in getattr(response, "output", []) or []:
            if getattr(output_item, "type", None) != "message":
                continue
            for content_item in getattr(output_item, "content", []) or []:
                content_type = getattr(content_item, "type", None)
                if content_type in ("output_text", "text"):
                    text_value = getattr(content_item, "text", None)
                    if isinstance(text_value, str) and text_value.strip():
                        parts.append(text_value.strip())
                    elif text_value is not None:
                        nested_text = getattr(text_value, "text", None)
                        if isinstance(nested_text, str) and nested_text.strip():
                            parts.append(nested_text.strip())
        return "\n".join(parts).strip()

    @staticmethod
    def _first_function_call(response: Any, function_name: str) -> Optional[Any]:
        """Return first Responses function call item by name."""
        for output_item in getattr(response, "output", []) or []:
            if getattr(output_item, "type", None) != "function_call":
                continue
            if getattr(output_item, "name", None) == function_name:
                return output_item
        return None

    @staticmethod
    def _clamp_output_instructions(instructions: str) -> str:
        normalized = (instructions or "").strip()
        if len(normalized) <= MAX_OUTPUT_INSTRUCTIONS_CHARS:
            return normalized
        return normalized[:MAX_OUTPUT_INSTRUCTIONS_CHARS].rstrip() + "\n[... truncated ...]"

    def _resolve_output_instructions(self, document_prompt_template_id: Optional[str]) -> str:
        if document_prompt_template_id:
            selected = self.document_prompt_manager.get_prompt_template(
                document_prompt_template_id
            )
            if selected and selected.instructions:
                return self._clamp_output_instructions(selected.instructions)
            logger.warning(
                "Assistant received unknown document_prompt_template_id=%s; falling back",
                document_prompt_template_id,
            )

        active = self.document_prompt_manager.get_active_prompt_template()
        if active and active.instructions:
            return self._clamp_output_instructions(active.instructions)

        return self._clamp_output_instructions(self.generator.DEFAULT_AGENT_INSTRUCTIONS)

    def _build_context_message(
        self, project_id: str, opened_document: Optional[OpenedDocumentContext]
    ) -> str:
        """Return a single user-role system-context message with project data."""
        context = self.generator.get_project_context(project_id)
        context_text = self.generator._build_context_text(context)

        parts: List[str] = []
        if context_text and context_text != "No project context available.":
            parts.append(
                "=== PROJECT CONTEXT ===\n"
                "These are all sources attached to the active project. Cite them "
                "inline when relevant."
            )
            parts.append(context_text)
        else:
            parts.append("=== PROJECT CONTEXT ===\n(No sources attached yet.)")

        if opened_document is not None:
            doc_title = opened_document.title or "Untitled"
            doc_content = opened_document.content or ""
            preview = doc_content
            was_truncated = False
            if len(preview) > MAX_INLINE_DOC_CHARS:
                preview = preview[:MAX_INLINE_DOC_CHARS] + "\n[... preview truncated ...]"
                was_truncated = True
            parts.append(
                f"\n\n=== OPEN DOCUMENT ===\n"
                f"Title: {doc_title}\n"
                f"Document ID: {opened_document.id}\n"
                f"Word count: {len(doc_content.split()) if doc_content else 0}\n"
                f"{'(preview truncated — full content is available when you call update_document)' if was_truncated else ''}\n\n"
                f"--- BEGIN DOCUMENT ---\n{preview}\n--- END DOCUMENT ---"
            )
        else:
            parts.append(
                "\n\n=== OPEN DOCUMENT ===\n(No document is currently open. "
                "Do not call update_document.)"
            )

        return "\n".join(parts)

    def _build_messages(
        self,
        project_id: str,
        user_message: str,
        history: List[AssistantChatMessage],
        opened_document: Optional[OpenedDocumentContext],
        output_instructions: str,
    ) -> List[Dict[str, str]]:
        messages: List[Dict[str, str]] = [
            {"role": "system", "content": ASSISTANT_SYSTEM_PROMPT},
            {"role": "system", "content": self._build_context_message(project_id, opened_document)},
            {
                "role": "system",
                "content": (
                    "=== OUTPUT INSTRUCTIONS ===\n"
                    "Apply the following response/document-format instructions to all "
                    "assistant replies and any document task proposals.\n\n"
                    f"{output_instructions}"
                ),
            },
        ]
        for m in history[-20:]:
            messages.append({"role": m.role, "content": m.content})
        messages.append({"role": "user", "content": user_message})
        return messages

    # ------------------------------------------------------------------ chat
    def chat(
        self,
        project_id: str,
        user_message: str,
        history: List[AssistantChatMessage],
        opened_document: Optional[OpenedDocumentContext],
        document_prompt_template_id: Optional[str] = None,
    ) -> Tuple[str, Optional[Union[DocumentUpdateAction, TaskProposalAction]]]:
        """Run the LLM call and dispatch on tool calls.

        Returns ``(reply_text, action_or_None)`` where ``action`` is one of:
        - ``DocumentUpdateAction`` — when the model called ``update_document``
          (only available if a document is currently open).
        - ``TaskProposalAction`` — when the model called ``propose_task``.
        - ``None`` — for plain chat replies.
        """
        output_instructions = self._resolve_output_instructions(document_prompt_template_id)
        messages = self._build_messages(
            project_id,
            user_message,
            history,
            opened_document,
            output_instructions,
        )
        has_open_doc = opened_document is not None

        # propose_task is always available; update_document only when a doc is open.
        tools: List[Dict[str, Any]] = [
            self._to_responses_function_tool(PROPOSE_TASK_TOOL),
            {"type": "web_search_preview"},
        ]
        if has_open_doc:
            tools.append(self._to_responses_function_tool(UPDATE_DOCUMENT_TOOL))

        kwargs: Dict[str, Any] = {
            "model": PROJECT_ASSISTANT_CHAT_MODEL,
            "input": messages,
            "max_output_tokens": 8000,
            "tools": tools,
            "tool_choice": "auto",
        }

        response = self.openai.responses.create(**kwargs)
        update_call = self._first_function_call(response, "update_document")
        propose_call = self._first_function_call(response, "propose_task")
        reply_text = self._extract_response_text(response)

        if update_call and opened_document is not None:
            try:
                args = json.loads(getattr(update_call, "arguments", None) or "{}")
            except json.JSONDecodeError:
                logger.exception("Failed to parse update_document arguments")
                args = {}

            updated_content = (args.get("updated_content") or "").replace("\x00", "")
            change_summary = (args.get("change_summary") or "Assistant edit").strip()
            reply = (args.get("reply") or f"Updated \"{opened_document.title}\".").strip()

            if not updated_content:
                # Model called the tool but didn't actually produce content — fall
                # back to treating this as a plain chat reply.
                return (
                    reply_text or "I wasn't able to produce an updated document. Could you rephrase?",
                    None,
                )

            action = self._apply_document_update(
                document_id=opened_document.id,
                previous_content=opened_document.content or "",
                updated_content=updated_content,
                change_summary=change_summary,
            )
            return reply, action

        if propose_call:
            try:
                args = json.loads(getattr(propose_call, "arguments", None) or "{}")
            except json.JSONDecodeError:
                logger.exception("Failed to parse propose_task arguments")
                args = {}

            name = (args.get("name") or "").strip()
            task_type = (args.get("task_type") or "").strip()
            prompt = (args.get("prompt") or "").strip()
            output_instructions_arg = (args.get("output_instructions") or "").strip()
            reply = (args.get("reply") or "Here's a task I drafted — approve or reject below.").strip()

            if not name or task_type not in ("document", "resource_finder") or not prompt:
                logger.warning(
                    "propose_task called with invalid args: name=%r task_type=%r prompt_len=%d",
                    name, task_type, len(prompt),
                )
                return (
                    reply_text
                    or "I tried to draft a task but couldn't fill in all the details. Could you rephrase?",
                    None,
                )

            # Sanitize recurrence so the proposal we return to the client is
            # always in a valid state. If the model set is_recurring=true but
            # picked an unknown / missing recurrence value, default to weekly
            # (the user can still change it in the proposal card).
            is_recurring = bool(args.get("is_recurring") or False)
            recurrence_raw = (args.get("recurrence") or "").strip().lower()
            recurrence: Optional[str] = (
                recurrence_raw if recurrence_raw in ("daily", "weekly", "monthly") else None
            )
            if is_recurring and recurrence is None:
                recurrence = "weekly"
            if not is_recurring:
                recurrence = None

            proposal_output_instructions: Optional[str] = None
            if task_type == "document":
                proposal_output_instructions = output_instructions_arg or output_instructions

            proposal = TaskProposalAction(
                name=name,
                task_type=task_type,  # type: ignore[arg-type]
                prompt=prompt,
                output_instructions=proposal_output_instructions,
                is_recurring=is_recurring,
                recurrence=recurrence,  # type: ignore[arg-type]
            )
            return reply, proposal

        if not reply_text:
            reply_text = "I'm here — could you rephrase what you'd like me to do?"
        return reply_text, None

    # ------------------------------------------------------- version helpers
    def _apply_document_update(
        self,
        document_id: str,
        previous_content: str,
        updated_content: str,
        change_summary: str,
    ) -> DocumentUpdateAction:
        """Append a new version row, update the document, bump version index."""
        now_iso = datetime.now(timezone.utc).isoformat()

        # Next version number = count of existing versions + 1. Use head=True
        # + count='exact' to avoid fetching rows.
        count_resp = (
            self.supabase.from_("project_document_versions")
            .select("id", count="exact")
            .eq("document_id", document_id)
            .execute()
        )
        existing = count_resp.count or 0
        next_version_number = existing + 1

        version_insert = (
            self.supabase.from_("project_document_versions")
            .insert(
                {
                    "document_id": document_id,
                    "version_number": next_version_number,
                    "content": updated_content,
                    "change_description": change_summary,
                }
            )
            .execute()
        )
        version_row = (version_insert.data or [{}])[0]

        word_count = len(updated_content.strip().split()) if updated_content else 0
        self.supabase.from_("project_documents").update(
            {
                "content": updated_content,
                "word_count": word_count,
                "current_version_index": existing,  # 0-based index of the new version
                "updated_at": now_iso,
            }
        ).eq("id", document_id).execute()

        return DocumentUpdateAction(
            document_id=document_id,
            updated_content=updated_content,
            change_summary=change_summary,
            word_count=word_count,
            version=DocumentVersionRef(
                id=version_row.get("id"),
                version_number=version_row.get("version_number", next_version_number),
                created_at=version_row.get("created_at", now_iso),
                change_description=change_summary,
            ),
        )

    def list_versions(self, document_id: str) -> DocumentVersionListResponse:
        doc_resp = (
            self.supabase.from_("project_documents")
            .select("id, current_version_index")
            .eq("id", document_id)
            .single()
            .execute()
        )
        doc = doc_resp.data or {}
        current_index = int(doc.get("current_version_index") or 0)

        versions_resp = (
            self.supabase.from_("project_document_versions")
            .select("id, version_number, change_description, created_at")
            .eq("document_id", document_id)
            .order("version_number", desc=False)
            .execute()
        )
        rows = versions_resp.data or []
        items: List[DocumentVersionListItem] = []
        for idx, row in enumerate(rows):
            items.append(
                DocumentVersionListItem(
                    id=row["id"],
                    version_number=row["version_number"],
                    change_description=row.get("change_description"),
                    created_at=row["created_at"],
                    is_current=(idx == current_index),
                )
            )
        return DocumentVersionListResponse(
            document_id=document_id,
            current_version_index=current_index,
            versions=items,
        )

    def restore_version(self, document_id: str, version_id: str) -> RestoreVersionResponse:
        """Restore a previous version.

        We preserve full history by appending a NEW version row whose content
        matches the selected version, rather than deleting later versions.
        """
        src_resp = (
            self.supabase.from_("project_document_versions")
            .select("id, document_id, content, version_number")
            .eq("id", version_id)
            .single()
            .execute()
        )
        src = src_resp.data or {}
        if src.get("document_id") != document_id:
            raise ValueError("Version does not belong to document")

        source_version_number = src.get("version_number")
        content = src.get("content") or ""

        action = self._apply_document_update(
            document_id=document_id,
            previous_content="",
            updated_content=content,
            change_summary=f"Restored from version {source_version_number}",
        )

        return RestoreVersionResponse(
            document_id=document_id,
            restored_from_version_id=version_id,
            new_version=action.version,
            content=content,
            word_count=action.word_count,
        )
