import importlib
import json
import logging
import os
import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from openai import OpenAI
from pydantic import BaseModel, Field

from backend.document_generator import DocumentGenerator
from backend.tasks.repository import TasksRepository


logger = logging.getLogger(__name__)


@dataclass
class TaskExecutionResult:
    summary: str
    document_payload: Optional[Dict[str, Any]]
    resources_payload: Optional[List[Dict[str, Any]]]
    citations: List[Dict[str, Any]]


class TaskExecutionService:
    """CrewAI-backed execution service for tasks domain."""

    def __init__(
        self,
        *,
        repository: TasksRepository,
        document_generator: Optional[DocumentGenerator] = None,
    ):
        self.repository = repository
        self.document_generator = document_generator
        self.openai_client: Optional[OpenAI] = None
        if os.getenv("OPENAI_API_KEY"):
            self.openai_client = OpenAI()

    def execute_task_run(self, run_id: str, task_id: str, project_id: str) -> None:
        """Background entrypoint that executes one run and persists lifecycle."""
        run_row = self.repository.get_task_run(project_id=project_id, run_id=run_id)
        if not run_row:
            logger.warning("Task run %s not found for project %s", run_id, project_id)
            return

        if run_row.get("status") in {"running", "completed", "failed"}:
            logger.info(
                "Skipping run %s with terminal/in-progress status %s",
                run_id,
                run_row.get("status"),
            )
            return

        task_row = self.repository.get_task(project_id=project_id, task_id=task_id)
        if not task_row:
            self.repository.mark_run_failed(run_id=run_id, error="Task not found")
            return

        try:
            self.repository.mark_run_running(run_id=run_id)
            self.repository.mark_task_running(task_id=task_id)

            context_text = self._build_project_context_text(project_id=project_id)
            result = self._execute_with_crewai(task=task_row, context_text=context_text)

            self.repository.create_task_outcome(
                task_run_id=run_id,
                task_id=task_id,
                project_id=project_id,
                user_id=task_row.get("user_id"),
                input_snapshot={
                    "name": task_row.get("name"),
                    "type": task_row.get("type"),
                    "prompt": task_row.get("prompt"),
                    "output_instructions": task_row.get("output_instructions"),
                    "document_prompt_template_id": task_row.get("document_prompt_template_id"),
                    "run_id": run_id,
                },
                summary=result.summary,
                document_payload=result.document_payload,
                resources_payload=result.resources_payload,
                citations=result.citations,
            )

            self.repository.mark_run_completed(run_id=run_id)
            self.repository.mark_task_completed(task_id=task_id)
        except Exception as exc:
            logger.exception("Task run %s failed", run_id)
            self.repository.mark_run_failed(run_id=run_id, error=str(exc))
            self.repository.mark_task_failed(task_id=task_id)
        finally:
            if task_row.get("is_recurring") and task_row.get("recurrence"):
                try:
                    self.repository.advance_next_run_at(task_id=task_id)
                except Exception:
                    logger.exception(
                        "Failed to advance next_run_at for recurring task %s",
                        task_id,
                    )

    def _build_project_context_text(self, *, project_id: str) -> str:
        if not self.document_generator:
            return "No project context available."

        context = self.document_generator.get_project_context(project_id)
        return self.document_generator._build_context_text(context)

    def _execute_with_crewai(
        self, *, task: Dict[str, Any], context_text: str
    ) -> TaskExecutionResult:
        Agent, Crew, Process, Task, BaseTool, LLM = self._load_crewai_symbols()

        task_type = task.get("type")
        prompt = task.get("prompt", "")
        name = task.get("name", "Untitled Task")
        output_instructions = task.get("output_instructions")
        service = self

        class QueryInput(BaseModel):
            """Single-field schema for tool calls to prevent malformed args."""

            query: Optional[str] = Field(
                default=None,
                description="Search query string for project context or web search.",
            )

            model_config = {"extra": "allow"}

        class ProjectContextSearchTool(BaseTool):
            name: str = "project_context_search"
            description: str = (
                "Search project context text for relevant snippets. "
                "Input must be a JSON object: {\"query\": \"<search terms>\"}."
            )
            args_schema: type = QueryInput

            def _run(self, query: Optional[str] = None, **extra: Any) -> str:
                normalized_query = service._resolve_tool_query(
                    query=query,
                    kwargs=extra,
                    fallback="project context",
                )
                return service._context_search(
                    context_text=context_text, query=normalized_query
                )

        web_fallback = f"{name} {prompt}".strip() or "project research"

        class WebSearchTool(BaseTool):
            name: str = "web_search"
            description: str = (
                "Search web for recent/authoritative supporting information. "
                "Input must be a JSON object: {\"query\": \"<search terms>\"}."
            )
            args_schema: type = QueryInput

            def _run(self, query: Optional[str] = None, **extra: Any) -> str:
                normalized_query = service._resolve_tool_query(
                    query=query,
                    kwargs=extra,
                    fallback=web_fallback,
                )
                return service._web_search(
                    normalized_query,
                    task_name=name,
                    task_prompt=prompt,
                )

        project_context_search = ProjectContextSearchTool()
        web_search = WebSearchTool()
        shared_llm = self._build_crewai_llm(LLM)

        if task_type == "document":
            return self._execute_document_with_crewai(
                Agent=Agent,
                Crew=Crew,
                Process=Process,
                Task=Task,
                shared_llm=shared_llm,
                project_context_search=project_context_search,
                web_search=web_search,
                task=task,
                task_name=name,
                prompt=prompt,
                context_text=context_text,
                output_instructions=output_instructions,
            )

        agent = Agent(
            role="Project Research Agent",
            goal="Produce a structured outcome for project task execution.",
            backstory="You are an expert assistant for drafting project documents and discovering relevant resources.",
            tools=[project_context_search, web_search],
            llm=shared_llm,
            verbose=True,
        )

        task_description = self._build_task_description(
            task_type=task_type,
            task_name=name,
            prompt=prompt,
            context_text=context_text,
            output_instructions=output_instructions,
        )
        expected_output = (
            "A JSON object with keys: summary, resources, citations."
        )
        crew_task = Task(
            description=task_description,
            expected_output=expected_output,
            agent=agent,
        )
        crew = Crew(agents=[agent], tasks=[crew_task], process=Process.sequential, verbose=True)
        raw_result = crew.kickoff()
        raw_text = self._stringify_result(raw_result)
        return self._normalize_result(task=task, raw_text=raw_text)

    def _execute_document_with_crewai(
        self,
        *,
        Agent: Any,
        Crew: Any,
        Process: Any,
        Task: Any,
        shared_llm: Any,
        project_context_search: Any,
        web_search: Any,
        task: Dict[str, Any],
        task_name: str,
        prompt: str,
        context_text: str,
        output_instructions: Optional[str],
    ) -> TaskExecutionResult:
        """
        Two-agent CrewAI flow for document tasks.

        Writer drafts long-form markdown (no JSON envelope) so its full
        max_tokens budget becomes content. Analyzer re-reads the original
        user request (including natural-language length cues like "5 pages"),
        expands or tightens the draft accordingly, and emits the FINAL JSON
        envelope that _normalize_result already understands. If the final
        body still falls short of the parsed target, we run one direct
        expansion pass to bring it up to spec.
        """
        target_words = self._estimate_target_words(
            prompt=prompt, output_instructions=output_instructions
        )
        if target_words:
            logger.info(
                "Document task %s parsed target_words=%s",
                task.get("id"),
                target_words,
            )

        writer_agent = Agent(
            role="Long-form Project Document Writer",
            goal=(
                "Draft a thorough, well-cited markdown document that fully addresses "
                "the user's request using the project context and web research."
            ),
            backstory=(
                "You are a meticulous research writer. You produce comprehensive, "
                "multi-section markdown documents with inline citations. You never "
                "pad with filler -- every paragraph adds new, source-grounded "
                "information. You honor explicit length requirements without "
                "stopping early."
            ),
            tools=[project_context_search, web_search],
            llm=shared_llm,
            max_iter=10,
            verbose=True,
        )
        analyzer_agent = Agent(
            role="Document Quality Analyzer and Editor",
            goal=(
                "Verify the draft satisfies the user's original request (including any "
                "length cues like '5 pages' or '2000 words'), then revise/expand it to "
                "fully match before emitting the final JSON envelope."
            ),
            backstory=(
                "You are an expert editor. You re-read the user's original request, "
                "detect explicit and implicit length/depth requirements, and produce "
                "the FINAL document. You expand thin drafts with cited evidence rather "
                "than padding, and tighten bloated drafts without losing requested "
                "content. You never return a document shorter than the user requested."
            ),
            tools=[project_context_search, web_search],
            llm=shared_llm,
            max_iter=10,
            verbose=True,
        )

        writer_task = Task(
            description=self._build_writer_description(
                task_name=task_name,
                prompt=prompt,
                context_text=context_text,
                output_instructions=output_instructions,
                target_words=target_words,
            ),
            expected_output=(
                "A comprehensive markdown document with a single H1 title, multiple "
                "H2/H3 sections, inline markdown citations for project sources "
                "(e.g. [File 1](url), [Highlight 2](url), [Link 3](url)) and full URLs "
                "for web sources. Output ONLY the markdown -- no JSON, no commentary."
                + (
                    f" The body MUST contain at least {int(target_words * 0.95)} words."
                    if target_words else ""
                )
            ),
            agent=writer_agent,
        )
        analyzer_task = Task(
            description=self._build_analyzer_description(
                task_name=task_name,
                prompt=prompt,
                context_text=context_text,
                output_instructions=output_instructions,
                target_words=target_words,
            ),
            expected_output=(
                "A single JSON object: "
                "{\"summary\": str, \"document\": {\"title\": str, \"content\": str}, "
                "\"citations\": [{\"title\": str, \"url\": str}]}. "
                + (
                    f"The document.content body MUST contain at least {int(target_words * 0.95)} words."
                    if target_words
                    else "The document.content must satisfy the user's length/depth requirements."
                )
            ),
            agent=analyzer_agent,
            context=[writer_task],
        )

        crew = Crew(
            agents=[writer_agent, analyzer_agent],
            tasks=[writer_task, analyzer_task],
            process=Process.sequential,
            verbose=True,
        )
        raw_result = crew.kickoff()
        raw_text = self._stringify_result(raw_result)

        writer_draft: Optional[str] = None
        try:
            if getattr(writer_task, "output", None) is not None:
                writer_draft = self._stringify_result(writer_task.output)
        except Exception:
            writer_draft = None

        result = self._normalize_result(
            task=task, raw_text=raw_text, writer_draft=writer_draft
        )

        if target_words and result.document_payload:
            result = self._enforce_min_words(
                result=result,
                target_words=target_words,
                prompt=prompt,
                context_text=context_text,
                output_instructions=output_instructions,
            )

        return result

    def _enforce_min_words(
        self,
        *,
        result: TaskExecutionResult,
        target_words: int,
        prompt: str,
        context_text: str,
        output_instructions: Optional[str],
    ) -> TaskExecutionResult:
        """
        Direct-OpenAI expansion fallback.

        If the CrewAI Analyzer still under-delivers on the parsed word target,
        run ONE more direct OpenAI call to expand the document up to the
        floor. This is the same model/path the document_generator uses, so it
        is known to honor max_tokens. Capped at 1 retry to control cost/latency.
        """
        if not self.openai_client:
            return result

        doc = result.document_payload or {}
        current_content = str(doc.get("content", "") or "")
        if not current_content.strip():
            return result

        current_words = self._count_words(current_content)
        min_words = int(target_words * 0.95)
        if current_words >= min_words:
            return result

        logger.info(
            "Document under target: %s words vs floor %s; running expansion pass.",
            current_words,
            min_words,
        )

        words_needed = max(target_words - current_words, 200)
        model = os.getenv("TASKS_EXPANSION_MODEL", "gpt-4o").strip() or "gpt-4o"
        try:
            max_tokens = int(os.getenv("TASKS_CREWAI_MAX_TOKENS", "16000"))
        except ValueError:
            max_tokens = 16000

        system_msg = (
            "You expand existing markdown documents to a hard word-count floor. "
            "You add real, source-grounded content (deeper analysis, new subsections, "
            "concrete examples). You NEVER pad with filler, repetition, or platitudes. "
            "You preserve every existing section, paragraph, and citation in place."
        )
        user_msg = (
            f"Original user request:\n{prompt}\n\n"
            + (
                f"Output style instructions (must still be honored):\n{str(output_instructions).strip()[:4000]}\n\n"
                if (output_instructions and str(output_instructions).strip())
                else ""
            )
            + "Project context you may cite from (use markdown links like "
            "[File 1](url), [Highlight 2](url), [Link 3](url) for project sources, "
            "full URLs for any web facts you already know):\n"
            f"{context_text[:10000]}\n\n"
            "=== CURRENT DOCUMENT (markdown) ===\n"
            f"{current_content}\n\n"
            "=== TASK ===\n"
            f"The current document body has roughly {current_words} words but the user "
            f"requested ~{target_words} words. You must EXPAND it so that the final body "
            f"is at least {min_words} words (need ~{words_needed} more words of real "
            "content).\n\n"
            "Rules:\n"
            "- Return the FULL revised markdown document, top to bottom. Do not return only the additions.\n"
            "- Keep the existing H1 title and the existing section ordering.\n"
            "- Expand by deepening existing sections with new paragraphs and by adding H3 "
            "subsections under existing H2 sections. You may add ONE additional H2 section "
            "if the topic genuinely warrants it.\n"
            "- Every new paragraph must add real information (analysis, evidence, examples, "
            "consequences, comparisons). No filler, no repetition.\n"
            "- Preserve every existing citation and add new ones for new content.\n"
            "- Output ONLY the markdown. No JSON, no commentary, no preamble."
        )

        try:
            response = self.openai_client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": system_msg},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.4,
                max_tokens=max_tokens,
            )
            expanded = (response.choices[0].message.content or "").strip()
            expanded = expanded.replace("\x00", "")
        except Exception:
            logger.exception("Expansion pass failed; keeping original analyzer output.")
            return result

        if not expanded:
            return result

        # Strip accidental code fences around the entire doc.
        fenced = re.match(r"^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$", expanded)
        if fenced:
            expanded = fenced.group(1).strip()

        new_words = self._count_words(expanded)
        if new_words <= current_words:
            logger.info(
                "Expansion pass did not increase length (was %s, now %s); keeping original.",
                current_words,
                new_words,
            )
            return result

        logger.info(
            "Expansion pass succeeded: %s -> %s words (floor %s).",
            current_words,
            new_words,
            min_words,
        )

        new_doc = {
            "title": str(doc.get("title") or "Generated Document"),
            "content": expanded,
        }
        new_citations = self._extract_markdown_link_citations(expanded)
        new_citations.extend(self._extract_url_citations(expanded))
        merged_citations = self._merge_citations(result.citations or [], new_citations)

        return TaskExecutionResult(
            summary=result.summary,
            document_payload=new_doc,
            resources_payload=None,
            citations=merged_citations,
        )

    @staticmethod
    def _load_crewai_symbols():
        """
        Lazily import CrewAI symbols at execution time.

        This avoids hard-failing API startup when CrewAI/transitive native deps
        are unavailable in an environment.
        """
        try:
            crewai_module = importlib.import_module("crewai")
            crewai_tools_module = importlib.import_module("crewai.tools")
            return (
                crewai_module.Agent,
                crewai_module.Crew,
                crewai_module.Process,
                crewai_module.Task,
                crewai_tools_module.BaseTool,
                crewai_module.LLM,
            )
        except Exception as exc:
            raise RuntimeError(f"CrewAI is not installed/importable: {exc}") from exc

    @staticmethod
    def _build_crewai_llm(LLM_cls: Any) -> Any:
        """
        Build a shared CrewAI LLM instance with an explicit, large output budget.

        Without an explicit max_tokens, CrewAI falls back to the provider's
        default cap and document tasks come out far shorter than the user
        requested (e.g. 1-2 pages instead of 5). Pulling the model from
        TASKS_CREWAI_MODEL keeps it overridable per environment.
        """
        model = os.getenv("TASKS_CREWAI_MODEL", "gpt-4o").strip() or "gpt-4o"
        try:
            max_tokens = int(os.getenv("TASKS_CREWAI_MAX_TOKENS", "16000"))
        except ValueError:
            max_tokens = 16000
        try:
            temperature = float(os.getenv("TASKS_CREWAI_TEMPERATURE", "0.4"))
        except ValueError:
            temperature = 0.4

        kwargs: Dict[str, Any] = {
            "model": model,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "max_completion_tokens": max_tokens,
        }
        try:
            return LLM_cls(**kwargs)
        except TypeError:
            kwargs.pop("max_completion_tokens", None)
            return LLM_cls(**kwargs)

    def _build_task_description(
        self,
        *,
        task_type: str,
        task_name: str,
        prompt: str,
        context_text: str,
        output_instructions: Optional[str] = None,
    ) -> str:
        style_block = ""
        normalized_style = str(output_instructions or "").strip()
        if normalized_style:
            style_block = (
                "Output Style Instructions:\n"
                f"{normalized_style[:4000]}\n\n"
            )

        common = (
            f"Task Name: {task_name}\n"
            f"Task Type: {task_type}\n"
            f"Prompt: {prompt}\n\n"
            f"{style_block}"
            "Project Context:\n"
            f"{context_text[:12000]}\n\n"
        )

        if task_type == "document":
            return (
                common
                + "Generate a proposed markdown document using the project context and prompt.\n"
                + "Return JSON: {\"summary\": str, \"document\": {\"title\": str, \"content\": str}, \"citations\": [{\"url\": str, \"title\": str}] }"
            )

        return (
            common
            + "Find relevant resources from project context and web search.\n"
            + "Return JSON: {\"summary\": str, \"resources\": [{\"title\": str, \"url\": str, \"description\": str}], \"citations\": [{\"url\": str, \"title\": str}] }"
        )

    # Approximate words per page used to translate "N pages" -> word target.
    # Single-spaced 11pt prose ~= 450-550 words/page. We pick 500 as a midpoint.
    WORDS_PER_PAGE: int = 500

    @staticmethod
    def _count_words(text: str) -> int:
        if not text:
            return 0
        # Strip markdown noise that shouldn't count: code fences, link URLs, table pipes.
        cleaned = re.sub(r"```[\s\S]*?```", " ", text)
        cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cleaned)
        cleaned = re.sub(r"[|#>*_`-]+", " ", cleaned)
        tokens = re.findall(r"[A-Za-z0-9][A-Za-z0-9'\-]*", cleaned)
        return len(tokens)

    @classmethod
    def _estimate_target_words(
        cls, *, prompt: str, output_instructions: Optional[str]
    ) -> Optional[int]:
        """
        Parse explicit length cues out of the user prompt / output instructions.

        Recognized patterns (case-insensitive):
        - "<N> pages"   -> N * WORDS_PER_PAGE  (e.g. "5 page summary" -> 2500)
        - "<N> words"   -> N
        - common qualitative cues -> rough word targets

        Returns None when no signal is detected; the model then falls back to
        topic-driven judgement.
        """
        haystack = " ".join(
            part for part in [prompt or "", output_instructions or ""] if part
        ).lower()
        if not haystack.strip():
            return None

        # "5 page", "5-page", "5 pages", "five pages"
        word_to_int = {
            "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
            "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
            "twelve": 12, "fifteen": 15, "twenty": 20,
        }
        for word, value in word_to_int.items():
            haystack = re.sub(rf"\b{word}[- ]page", f"{value}-page", haystack)
            haystack = re.sub(rf"\b{word} pages", f"{value} pages", haystack)

        page_match = re.search(r"(\d{1,3})\s*[- ]?\s*page", haystack)
        if page_match:
            try:
                pages = max(1, min(int(page_match.group(1)), 50))
                return pages * cls.WORDS_PER_PAGE
            except ValueError:
                pass

        word_match = re.search(r"(\d{2,5})\s*[- ]?\s*word", haystack)
        if word_match:
            try:
                return max(100, min(int(word_match.group(1)), 25000))
            except ValueError:
                pass

        qualitative = [
            (r"\b(comprehensive|in[- ]depth|deep[- ]dive|exhaustive)\b", 2500),
            (r"\b(detailed|thorough)\b", 1800),
            (r"\b(long[- ]form|long\b)\b", 2200),
            (r"\b(brief|short|quick)\b", 400),
            (r"\b(executive summary|tl;?dr)\b", 350),
        ]
        for pattern, target in qualitative:
            if re.search(pattern, haystack):
                return target

        return None

    @staticmethod
    def _build_writer_description(
        *,
        task_name: str,
        prompt: str,
        context_text: str,
        output_instructions: Optional[str] = None,
        target_words: Optional[int] = None,
    ) -> str:
        style_block = ""
        normalized_style = str(output_instructions or "").strip()
        if normalized_style:
            style_block = (
                "Output Style Instructions:\n"
                f"{normalized_style[:4000]}\n\n"
            )

        if target_words and target_words > 0:
            min_words = int(target_words * 0.95)
            length_block = (
                "LENGTH REQUIREMENT (HARD FLOOR -- non-negotiable):\n"
                f"- The BODY of your markdown (everything below the H1 title) MUST contain at least {min_words} words.\n"
                f"- Aim for approximately {target_words} words. Going slightly above is OK; going below is NOT.\n"
                "- Plan an outline that genuinely needs this many words BEFORE you start writing. "
                "Allocate words across sections (e.g. ~"
                f"{max(150, target_words // 5)} words per major section).\n"
                "- Use multiple H2 sections AND H3 subsections. Each section should contain several "
                "substantive paragraphs, not one-liners.\n"
                "- Do NOT stop early. Do NOT summarize at the end with phrases like 'in conclusion' "
                "until you have hit the word floor.\n\n"
            )
        else:
            length_block = (
                "Length: match any length cues the user gave (e.g. '5 pages', 'long', 'brief', "
                "'2000 words'). Page -> words conversion: 1 page ~= 500 words single-spaced.\n\n"
            )

        return (
            f"Task Name: {task_name}\n"
            f"User Request: {prompt}\n\n"
            f"{style_block}"
            f"{length_block}"
            "Project Context (curated snippets you MUST cite from when relevant):\n"
            f"{context_text[:12000]}\n\n"
            "Write a thorough, well-structured markdown document that fully addresses the user's request.\n"
            "Requirements:\n"
            "- Start with a single H1 title line (e.g. '# Title').\n"
            "- Use multiple H2 sections and H3 subsections that cover the topic in depth.\n"
            "- Weave in inline markdown citations using the Reference URL values from the project context "
            "(e.g. [File 1](url), [Highlight 2](url), [Link 3](url)). Add web citations as full URLs where you used web_search.\n"
            "- Be comprehensive, not generic. Add concrete details, examples, data, and source-grounded claims.\n"
            "- Output ONLY the markdown document. No JSON, no preamble, no commentary."
        )

    @staticmethod
    def _build_analyzer_description(
        *,
        task_name: str,
        prompt: str,
        context_text: str,
        output_instructions: Optional[str] = None,
        target_words: Optional[int] = None,
    ) -> str:
        style_block = ""
        normalized_style = str(output_instructions or "").strip()
        if normalized_style:
            style_block = (
                "Output Style Instructions (must still be honored):\n"
                f"{normalized_style[:4000]}\n\n"
            )

        if target_words and target_words > 0:
            min_words = int(target_words * 0.95)
            length_block = (
                "LENGTH REQUIREMENT (HARD FLOOR -- non-negotiable):\n"
                f"- The user requested approximately {target_words} words of body content.\n"
                f"- Your final document.content MUST contain at least {min_words} words in the BODY "
                "(everything below the H1 title).\n"
                "- BEFORE returning, mentally count the words in your document.content. If it is under "
                f"{min_words}, you MUST keep expanding (add subsections, deepen analysis, add cited "
                "evidence, add concrete examples from project_context_search and web_search) until "
                "you cross the floor. Repeat as many times as needed.\n"
                "- Do NOT stop early. Do NOT return placeholders like '[expand here]'. Write the "
                "actual prose.\n"
                "- Padding/filler/repetition is explicitly forbidden -- but the floor still applies, "
                "so add MORE real content instead.\n\n"
            )
        else:
            length_block = (
                "Length: detect any cues in the user request (e.g. '5 pages', '2000 words', "
                "'long-form', 'brief', 'comprehensive'). Page -> words conversion: 1 page ~= 500 "
                "words single-spaced. If the draft is shorter than the user's request implies, "
                "EXPAND it with cited evidence; do not pad with filler.\n\n"
            )

        return (
            "You are reviewing the WRITER's draft (available via your task context) "
            "against the original user request.\n\n"
            f"Original Task Name: {task_name}\n"
            f"Original User Request: {prompt}\n\n"
            f"{style_block}"
            f"{length_block}"
            "Available Project Context (you may pull more from this and from web_search to expand):\n"
            f"{context_text[:8000]}\n\n"
            "Your job:\n"
            "1) Read the WRITER's draft from your task context.\n"
            "2) Check it against the user's request and the LENGTH REQUIREMENT above.\n"
            "3) If the draft is short, EXPAND it: deepen existing sections, add subsections, add "
            "concrete examples, and add source-grounded paragraphs using project_context_search and "
            "web_search. Real content only -- no filler.\n"
            "4) If the draft significantly exceeds what the user asked for, tighten it while keeping "
            "every requested topic.\n"
            "5) Preserve existing inline citations from the draft and add new ones for any new content. "
            "Use markdown link form like [File 1](url), [Highlight 2](url), [Link 3](url) for project "
            "sources, and full URLs for web sources.\n"
            "6) Keep a single H1 title and a clear H2/H3 section structure.\n\n"
            "Output ONLY a single JSON object (no code fences, no preamble) with this exact shape:\n"
            "{\"summary\": \"<2-4 sentence executive summary>\", "
            "\"document\": {\"title\": \"<document title>\", "
            "\"content\": \"<the FINAL revised markdown document>\"}, "
            "\"citations\": [{\"title\": \"<source title>\", \"url\": \"<url>\"}]}"
        )

    @staticmethod
    def _stringify_result(result: Any) -> str:
        if hasattr(result, "model_dump_json"):
            return result.model_dump_json()
        if hasattr(result, "raw"):
            return str(result.raw)
        return str(result)

    def _normalize_result(
        self,
        *,
        task: Dict[str, Any],
        raw_text: str,
        writer_draft: Optional[str] = None,
    ) -> TaskExecutionResult:
        parsed = self._extract_json(raw_text)
        task_type = task.get("type")

        if task_type == "document":
            document_payload = None
            summary = ""
            citations: List[Dict[str, Any]] = []
            if parsed:
                summary = str(parsed.get("summary", "")).strip()
                document_payload = self._normalize_document_payload(
                    parsed.get("document"),
                    default_title=task.get("name", "Generated Document"),
                )
                citations = self._normalize_citations(parsed.get("citations"))
            if not document_payload:
                # Prefer the Writer's raw markdown over the Analyzer's malformed
                # raw_text so users still get useful content if Analyzer fails
                # to emit valid JSON.
                fallback_content = (writer_draft or "").strip() or raw_text
                document_payload = {
                    "title": task.get("name", "Generated Document"),
                    "content": fallback_content,
                }
            if not summary:
                summary = "Generated proposed document draft."

            # Deterministically rewrite placeholder references (e.g. Highlight 1)
            # using backend context mapping so links are stable and model typos do
            # not leak into user-visible output.
            content = (
                str(document_payload.get("content", ""))
                if isinstance(document_payload, dict)
                else str(raw_text)
            )
            project_id = str(task.get("project_id") or "").strip()
            if self.document_generator and project_id:
                try:
                    context = self.document_generator.get_project_context(project_id)
                    content = self.document_generator.linkify_reference_placeholders(
                        content=content,
                        project_id=project_id,
                        context=context,
                    )
                except Exception:
                    logger.exception(
                        "Failed deterministic link rewrite for task %s", task.get("id")
                    )
            if isinstance(document_payload, dict):
                document_payload["content"] = content

            rewritten_citations = self._extract_markdown_link_citations(content)
            rewritten_citations.extend(self._extract_url_citations(content))

            if not citations:
                citations = rewritten_citations
            else:
                citations = self._merge_citations(citations, rewritten_citations)
            return TaskExecutionResult(
                summary=summary,
                document_payload=document_payload,
                resources_payload=None,
                citations=citations,
            )

        resources_payload: List[Dict[str, Any]] = []
        summary = ""
        citations = []
        if parsed:
            summary = str(parsed.get("summary", "")).strip()
            resources_payload = self._normalize_resources(parsed.get("resources"))
            citations = self._normalize_citations(parsed.get("citations"))
        if not resources_payload:
            resources_payload = self._extract_resources_from_text(raw_text)
        if not summary:
            summary = "Found proposed resources for review."
        if not citations:
            citations = self._extract_url_citations(raw_text)
        return TaskExecutionResult(
            summary=summary,
            document_payload=None,
            resources_payload=resources_payload,
            citations=citations,
        )

    @staticmethod
    def _coerce_tool_query(value: Any) -> str:
        if isinstance(value, str):
            return value.strip()
        if isinstance(value, dict):
            description = value.get("description")
            if isinstance(description, str) and description.strip():
                return description.strip()
            for fallback_key in ("query", "input", "text", "value", "type"):
                nested = value.get(fallback_key)
                if isinstance(nested, str) and nested.strip():
                    return nested.strip()
            return json.dumps(value)
        return str(value)

    @staticmethod
    def _resolve_tool_query(*, query: Any, kwargs: Dict[str, Any], fallback: str) -> str:
        """
        Resolve tool query from tolerant call shapes.

        CrewAI occasionally emits malformed payloads like:
        - {"description": "...", "type": "Any"} (missing query)
        - {"query": {"description": "..."}}
        This resolver avoids hard failures and still provides useful input.
        """
        normalized_direct = TaskExecutionService._coerce_tool_query(query).strip()
        if normalized_direct and normalized_direct.lower() not in {"none", "null"}:
            return normalized_direct

        if kwargs:
            if "query" in kwargs:
                nested = TaskExecutionService._coerce_tool_query(kwargs.get("query")).strip()
                if nested and nested.lower() not in {"none", "null"}:
                    return nested

            for key in ("description", "input", "text", "value"):
                if key in kwargs:
                    nested = TaskExecutionService._coerce_tool_query(kwargs.get(key)).strip()
                    if nested and nested.lower() not in {"none", "null"}:
                        return nested

            packed = TaskExecutionService._coerce_tool_query(kwargs).strip()
            if packed and packed.lower() not in {"none", "null", "{}"}:
                return packed

        return fallback

    @staticmethod
    def _normalize_document_payload(
        value: Any, *, default_title: str
    ) -> Optional[Dict[str, Any]]:
        if isinstance(value, dict):
            return {
                "title": str(value.get("title", default_title)).strip() or default_title,
                "content": value.get("content", ""),
            }

        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return None
            try:
                parsed = json.loads(stripped)
                if isinstance(parsed, dict):
                    nested_document = parsed.get("document")
                    if isinstance(nested_document, dict):
                        return {
                            "title": str(
                                nested_document.get("title", default_title)
                            ).strip()
                            or default_title,
                            "content": nested_document.get("content", ""),
                        }
                    if "title" in parsed or "content" in parsed:
                        return {
                            "title": str(parsed.get("title", default_title)).strip()
                            or default_title,
                            "content": parsed.get("content", ""),
                        }
            except Exception:
                pass
            return {"title": default_title, "content": value}

        return None

    @staticmethod
    def _unwrap_json_container(parsed: Any) -> Any:
        if not isinstance(parsed, dict):
            return parsed

        if isinstance(parsed.get("json_dict"), dict):
            return parsed.get("json_dict")

        if "document" in parsed or "resources" in parsed:
            return parsed

        # CrewAI often wraps final output in {"raw": "<json string>"}.
        raw_value = parsed.get("raw")
        if isinstance(raw_value, str):
            nested = TaskExecutionService._parse_json_text(raw_value)
            if isinstance(nested, dict):
                return nested
        elif isinstance(raw_value, dict):
            return raw_value

        tasks_output = parsed.get("tasks_output")
        if isinstance(tasks_output, list):
            for item in tasks_output:
                if not isinstance(item, dict):
                    continue
                item_raw = item.get("raw")
                if isinstance(item_raw, str):
                    nested = TaskExecutionService._parse_json_text(item_raw)

                    if isinstance(nested, dict):
                        return nested

        return parsed

    @staticmethod
    def _extract_json(raw_text: str) -> Optional[Dict[str, Any]]:
        parsed = TaskExecutionService._parse_json_text(raw_text)
        try:
            parsed = TaskExecutionService._unwrap_json_container(parsed)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None

    @staticmethod
    def _parse_json_text(text: str) -> Optional[Dict[str, Any]]:
        stripped = text.strip()
        if not stripped:
            return None

        try:
            parsed = json.loads(stripped)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            pass

        fenced_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", stripped, flags=re.DOTALL)
        if fenced_match:
            try:
                parsed = json.loads(fenced_match.group(1))
                return parsed if isinstance(parsed, dict) else None
            except Exception:
                pass

        match = re.search(r"\{.*\}", stripped, flags=re.DOTALL)
        if not match:
            return None
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None

    @staticmethod
    def _normalize_citations(value: Any) -> List[Dict[str, Any]]:
        if not isinstance(value, list):
            return []
        citations: List[Dict[str, Any]] = []
        for item in value:
            if isinstance(item, dict):
                citations.append(
                    {
                        "title": str(item.get("title", "")).strip(),
                        "url": str(item.get("url", "")).strip(),
                    }
                )
            elif isinstance(item, str):
                citations.append({"title": item.strip(), "url": ""})
        return [c for c in citations if c.get("title") or c.get("url")]

    @staticmethod
    def _normalize_resources(value: Any) -> List[Dict[str, Any]]:
        if not isinstance(value, list):
            return []
        resources: List[Dict[str, Any]] = []
        for item in value:
            if not isinstance(item, dict):
                continue
            resources.append(
                {
                    "title": str(item.get("title", "")).strip(),
                    "url": str(item.get("url", "")).strip(),
                    "description": str(item.get("description", "")).strip(),
                    "status": "pending",
                }
            )
        return [r for r in resources if r.get("title") or r.get("url")]

    @staticmethod
    def _extract_url_citations(text: str) -> List[Dict[str, Any]]:
        urls = list(dict.fromkeys(re.findall(r"https?://[^\s)>\"]+", text)))
        return [{"title": url, "url": url} for url in urls]

    @staticmethod
    def _extract_markdown_link_citations(text: str) -> List[Dict[str, Any]]:
        citations: List[Dict[str, Any]] = []
        for title, url in re.findall(r"\[([^\]]+)\]\((https?://[^\s)]+|/[^\s)]+)\)", text):
            citations.append({"title": title.strip(), "url": url.strip()})
        return citations

    @staticmethod
    def _merge_citations(
        existing: List[Dict[str, Any]], additions: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        merged: List[Dict[str, str]] = []
        seen_urls: Dict[str, int] = {}

        def add_one(item: Dict[str, Any]) -> None:
            title = str(item.get("title", "")).strip()
            url = str(item.get("url", "")).strip()
            if not title and not url:
                return
            if url and url in seen_urls:
                idx = seen_urls[url]
                if not merged[idx]["title"] and title:
                    merged[idx]["title"] = title
                return
            merged.append({"title": title, "url": url})
            if url:
                seen_urls[url] = len(merged) - 1

        for item in existing or []:
            if isinstance(item, dict):
                add_one(item)
        for item in additions or []:
            if isinstance(item, dict):
                add_one(item)

        return [c for c in merged if c.get("title") or c.get("url")]

    def _extract_resources_from_text(self, text: str) -> List[Dict[str, Any]]:
        urls = list(dict.fromkeys(re.findall(r"https?://[^\s)>\"]+", text)))
        if not urls:
            return [
                {
                    "title": "CrewAI Result",
                    "url": "",
                    "description": text[:500],
                    "status": "pending",
                }
            ]
        resources = []
        for url in urls:
            resources.append(
                {
                    "title": url,
                    "url": url,
                    "description": "Discovered by CrewAI resource search.",
                    "status": "pending",
                }
            )
        return resources

    @staticmethod
    def _context_search(*, context_text: str, query: str) -> str:
        if not context_text.strip():
            return "No context available."
        terms = [token.lower() for token in re.split(r"\W+", query) if token.strip()]
        lines = context_text.splitlines()
        matches: List[str] = []
        for line in lines:
            lowered = line.lower()
            if any(term in lowered for term in terms):
                matches.append(line.strip())
            if len(matches) >= 12:
                break
        if not matches:
            return context_text[:1800]
        return "\n".join(matches[:12])

    def _web_search(
        self,
        query: str,
        *,
        task_name: Optional[str] = None,
        task_prompt: Optional[str] = None,
    ) -> str:
        enriched_query = self._build_web_search_input(
            query=query, task_name=task_name, task_prompt=task_prompt
        )
        if not self.openai_client:
            return f"Web search unavailable (no OPENAI_API_KEY). Query: {enriched_query}"
        model = os.getenv("OPENAI_WEB_SEARCH_MODEL", "gpt-5")
        print("********************")
        print(f"**WEB SEARCHING: {enriched_query}")
        print("********************")

        instructions = (
            "You are a research assistant. Search the web for reliable sources/data "
            "based on the user's task context and the specific query. Prefer the "
            "specific query for retrieval focus, and use the task context to "
            "disambiguate. Answer based only on retrieved sources."
        )
        try:
            response = self.openai_client.responses.create(
                model=model,
                instructions=instructions,
                tools=[{"type": "web_search_preview"}],
                tool_choice="auto",
                reasoning={"effort": "medium"},
                input=enriched_query,
                include=["web_search_call.action.sources"],
            )
            text = (response.output_text or "").strip()
            if text:
                return text
        except Exception as exc:
            logger.warning("Web search failed for query %s: %s", enriched_query, exc)
        return f"Web search failed for query: {enriched_query}"

    @staticmethod
    def _build_web_search_input(
        *,
        query: str,
        task_name: Optional[str],
        task_prompt: Optional[str],
    ) -> str:
        sections: List[str] = []
        if task_name:
            sections.append(f"Task: {task_name.strip()}")
        if task_prompt:
            sections.append(f"Original user prompt: {task_prompt.strip()}")
        sections.append(f"Specific search query: {query.strip()}")
        return "\n".join(sections)

