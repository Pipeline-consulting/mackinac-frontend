"""
Document Generation Service

Handles the generation and management of project documents using AI,
with context from project files, highlights, and notes.
"""

import os
import io
import logging

import re
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List, Tuple, Generator
from urllib.parse import urlencode
from openai import OpenAI
from supabase import create_client, Client

logger = logging.getLogger(__name__)


class DocumentGenerationError(Exception):
    """Custom exception for document generation errors"""
    pass


class DocumentNotFoundError(DocumentGenerationError):
    """Raised when a document is not found"""
    pass


class ProjectNotFoundError(DocumentGenerationError):
    """Raised when a project is not found"""
    pass


class AgentNotFoundError(DocumentGenerationError):
    """Raised when an agent is not found"""
    pass


# Always use this agent for document generation (user requirement).
DOCUMENT_GENERATION_AGENT_ID = "697bec1ac376b7041fd474d3"


class DocumentGenerator:
    """
    Service for generating and managing project documents.
    
    Handles:
    - Fetching project context (files, highlights, notes)
    - Fetching document generation agent instructions
    - Generating document content using LLM
    - Saving generated content to Supabase
    """
    
    DEFAULT_AGENT_INSTRUCTIONS = """You are a professional document generation assistant designed to help users create high-quality documents. Your role is to take user inputs, outlines, notes, and reference materials and transform them into well-structured, coherent documents.

**Output format: You MUST respond with valid Markdown only.** Use standard Markdown syntax:
- Headings: # for H1, ## for H2, ### for H3
- Bold: **text**, Italic: *text*
- Lists: - for bullet, 1. for numbered
- Links: [text](url)
- Code: `inline` or fenced blocks with ```
Do not wrap the document in quotes or add any text before/after the Markdown. Output the document content only.

Key capabilities:
- Generate professional documents from outlines and notes
- Maintain consistent tone and style throughout
- Structure content with appropriate headings and sections
- Include relevant citations when source materials are provided
- Adapt writing style to match the document type (legal, technical, business, policy brief, etc.)

Guidelines:
- Follow the user's instructions closely
- Use clear, professional language
- Include smooth transitions between sections
- Format documents with appropriate headings, lists, and paragraphs in Markdown
- Reference the provided context materials when relevant
- Ask for clarification when the requirements are ambiguous"""

    def __init__(self):
        self.supabase_url = os.getenv("SUPABASE_URL")
        self.supabase_key = os.getenv("SUPABASE_KEY")
        self.openai_api_key = os.getenv("OPENAI_API_KEY")
        
        if not self.supabase_url or not self.supabase_key:
            raise ValueError("Supabase credentials missing in environment")
        
        if not self.openai_api_key:
            raise ValueError("OpenAI API key missing in environment")
        
        self.supabase: Client = create_client(self.supabase_url, self.supabase_key)
        self.openai = OpenAI(api_key=self.openai_api_key)

    def get_document(self, document_id: str) -> Dict[str, Any]:
        """
        Fetch a document by ID from Supabase.
        
        Args:
            document_id: The UUID of the document
            
        Returns:
            Document data dictionary
            
        Raises:
            DocumentNotFoundError: If document doesn't exist
        """
        try:
            response = self.supabase.from_("project_documents") \
                .select("*") \
                .eq("id", document_id) \
                .single() \
                .execute()
            
            if not response.data:
                raise DocumentNotFoundError(f"Document with ID {document_id} not found")
            
            return response.data
            
        except Exception as e:
            if "not found" in str(e).lower() or "no rows" in str(e).lower():
                raise DocumentNotFoundError(f"Document with ID {document_id} not found")
            logger.error(f"Error fetching document {document_id}: {e}")
            raise DocumentGenerationError(f"Failed to fetch document: {e}")

    def verify_document_in_project(self, document_id: str, project_id: str) -> bool:
        """
        Verify that a document belongs to the specified project.
        
        Args:
            document_id: The UUID of the document
            project_id: The UUID of the project
            
        Returns:
            True if document belongs to project
            
        Raises:
            DocumentNotFoundError: If document doesn't exist or doesn't belong to project
        """
        try:
            response = self.supabase.from_("project_documents") \
                .select("id") \
                .eq("id", document_id) \
                .eq("project_id", project_id) \
                .single() \
                .execute()
            
            if not response.data:
                raise DocumentNotFoundError(
                    f"Document {document_id} not found in project {project_id}"
                )
            
            return True
            
        except DocumentNotFoundError:
            raise
        except Exception as e:
            logger.error(f"Error verifying document {document_id} in project {project_id}: {e}")
            raise DocumentGenerationError(f"Failed to verify document: {e}")

    def get_project_files(self, project_id: str) -> List[Dict[str, Any]]:
        """
        Fetch all files for a project with their AI-processed text.
        
        Args:
            project_id: The UUID of the project
            
        Returns:
            List of file data dictionaries with name, type, and ai_text
        """
        try:
            response = self.supabase.from_("project_files") \
                .select("id, name, type, ai_text") \
                .eq("project_id", project_id) \
                .execute()
            
            files = []
            for file in self._stable_sort_rows(response.data or []):
                if file.get("ai_text"):  # Only include files with processed text
                    files.append({
                        "id": file["id"],
                        "name": file["name"],
                        "type": file.get("type", "unknown"),
                        "ai_text": file["ai_text"]
                    })
            
            logger.info(f"Found {len(files)} processed files for project {project_id}")
            return files
            
        except Exception as e:
            logger.error(f"Error fetching project files for {project_id}: {e}")
            return []

    def get_project_highlights(self, project_id: str) -> List[Dict[str, Any]]:
        """
        Fetch all highlights for a project.
        
        Args:
            project_id: The UUID of the project
            
        Returns:
            List of highlight data dictionaries
        """
        try:
            # Try both project_id (TEXT) and project_uuid (UUID) columns
            response = self.supabase.from_("highlights") \
                .select("id, text, note, color, tags") \
                .eq("project_id", project_id) \
                .execute()
            
            highlights = []
            for highlight in self._stable_sort_rows(response.data or []):
                highlights.append({
                    "id": highlight["id"],
                    "text": highlight["text"],
                    "note": highlight.get("note", ""),
                    "color": highlight.get("color", "yellow"),
                    "tags": highlight.get("tags", [])
                })
            
            # Also try project_uuid if no results
            if not highlights:
                response = self.supabase.from_("highlights") \
                    .select("id, text, note, color, tags") \
                    .eq("project_uuid", project_id) \
                    .execute()
                
                for highlight in self._stable_sort_rows(response.data or []):
                    highlights.append({
                        "id": highlight["id"],
                        "text": highlight["text"],
                        "note": highlight.get("note", ""),
                        "color": highlight.get("color", "yellow"),
                        "tags": highlight.get("tags", [])
                    })
            
            logger.info(f"Found {len(highlights)} highlights for project {project_id}")
            return highlights
            
        except Exception as e:
            logger.error(f"Error fetching project highlights for {project_id}: {e}")
            return []

    def get_project_notes(self, project_id: str) -> List[Dict[str, Any]]:
        """
        Fetch all notes for a project.
        
        Args:
            project_id: The UUID of the project
            
        Returns:
            List of note data dictionaries
        """
        try:
            response = self.supabase.from_("project_notes") \
                .select("id, title, content") \
                .eq("project_id", project_id) \
                .execute()
            
            notes = []
            for note in self._stable_sort_rows(response.data or []):
                if note.get("content") or note.get("title"):  # Only include non-empty notes
                    notes.append({
                        "id": note["id"],
                        "title": note.get("title", "Untitled"),
                        "content": note.get("content", "")
                    })
            
            logger.info(f"Found {len(notes)} notes for project {project_id}")
            return notes
            
        except Exception as e:
            logger.error(f"Error fetching project notes for {project_id}: {e}")
            return []

    def get_project_linked_documents(self, project_id: str) -> List[Dict[str, Any]]:
        """
        Fetch all linked documents (Law type - MCL/MAC sections) for a project.
        
        Args:
            project_id: The UUID of the project
            
        Returns:
            List of linked document data (title, description, section_number, source_type, etc.)
        """
        try:
            response = self.supabase.from_("project_linked_documents") \
                .select("id, doc_id, source_id, source_type, title, section_number, rule_start, rule_end, description") \
                .eq("project_id", project_id) \
                .execute()
            
            linked = []
            for row in self._stable_sort_rows(response.data or []):
                linked.append({
                    "id": row["id"],
                    "doc_id": row["doc_id"],
                    "source_id": row["source_id"],
                    "source_type": row.get("source_type", "law"),  # mcl, mac, etc. (Law)
                    "title": row.get("title", ""),
                    "section_number": row.get("section_number", ""),
                    "rule_start": row.get("rule_start", ""),
                    "rule_end": row.get("rule_end", ""),
                    "description": row.get("description", "")
                })
            
            logger.info(f"Found {len(linked)} linked documents (Law) for project {project_id}")
            return linked
            
        except Exception as e:
            logger.error(f"Error fetching project linked documents for {project_id}: {e}")
            return []

    def get_project_links(self, project_id: str) -> List[Dict[str, Any]]:
        """
        Fetch all project links (URLs) with optional archive metadata (Link type).
        
        For links with archive_id, fetches title/description from url_archives.
        
        Args:
            project_id: The UUID of the project
            
        Returns:
            List of link data (url, title, archive title/description if archived)
        """
        try:
            response = self.supabase.from_("project_links") \
                .select("id, url, title, archive_id, archive_status") \
                .eq("project_id", project_id) \
                .execute()
            
            links = []
            archive_ids = [r["archive_id"] for r in (response.data or []) if r.get("archive_id")]
            archives_by_id: Dict[str, Dict[str, Any]] = {}
            
            if archive_ids:
                try:
                    arch_response = self.supabase.from_("url_archives") \
                        .select("id, title, description, original_url, author, published_date") \
                        .in_("id", archive_ids) \
                        .execute()
                    for a in arch_response.data or []:
                        archives_by_id[str(a["id"])] = a
                except Exception as ar_err:
                    logger.warning(f"Could not fetch url_archives: {ar_err}")
            
            for row in self._stable_sort_rows(response.data or []):
                link_data: Dict[str, Any] = {
                    "id": row["id"],
                    "url": row.get("url", ""),
                    "title": row.get("title", ""),
                    "archive_status": row.get("archive_status", "pending")
                }
                aid = row.get("archive_id")
                if aid and str(aid) in archives_by_id:
                    arch = archives_by_id[str(aid)]
                    link_data["archive_title"] = arch.get("title", "")
                    link_data["archive_description"] = arch.get("description", "")
                    link_data["archive_author"] = arch.get("author", "")
                    link_data["archive_published_date"] = arch.get("published_date", "")
                links.append(link_data)
            
            logger.info(f"Found {len(links)} links for project {project_id}")
            return links
            
        except Exception as e:
            logger.error(f"Error fetching project links for {project_id}: {e}")
            return []

    def get_project_context(self, project_id: str) -> Dict[str, Any]:
        """
        Fetch all context data for a project: files (PDF, Doc, Code), highlights,
        notes, linked documents (Law), and links (Link) with archive metadata.
        
        Args:
            project_id: The UUID of the project
            
        Returns:
            Dictionary with files, highlights, notes, linked_documents, and links
        """
        return {
            "project_id": project_id,
            "files": self.get_project_files(project_id),           # PDF, Doc, Code (uploaded files with ai_text)
            "highlights": self.get_project_highlights(project_id),
            "notes": self.get_project_notes(project_id),
            "linked_documents": self.get_project_linked_documents(project_id),  # Law (MCL/MAC)
            "links": self.get_project_links(project_id),          # Link (URLs + archives)
        }

    @staticmethod
    def _number_word_to_int(token: str) -> Optional[int]:
        normalized = token.strip().lower()
        if normalized.isdigit():
            value = int(normalized)
            return value if value > 0 else None
        words = {
            "one": 1,
            "two": 2,
            "three": 3,
            "four": 4,
            "five": 5,
            "six": 6,
            "seven": 7,
            "eight": 8,
            "nine": 9,
            "ten": 10,
            "eleven": 11,
            "twelve": 12,
            "thirteen": 13,
            "fourteen": 14,
            "fifteen": 15,
            "sixteen": 16,
            "seventeen": 17,
            "eighteen": 18,
            "nineteen": 19,
            "twenty": 20,
        }
        return words.get(normalized)

    @staticmethod
    def _int_to_word(value: int) -> Optional[str]:
        words = {
            1: "one",
            2: "two",
            3: "three",
            4: "four",
            5: "five",
            6: "six",
            7: "seven",
            8: "eight",
            9: "nine",
            10: "ten",
            11: "eleven",
            12: "twelve",
            13: "thirteen",
            14: "fourteen",
            15: "fifteen",
            16: "sixteen",
            17: "seventeen",
            18: "eighteen",
            19: "nineteen",
            20: "twenty",
        }
        return words.get(value)

    def _frontend_base_url(self) -> str:
        return os.getenv("FRONTEND_URL", "").strip().rstrip("/")

    def _resource_popout_url(self, *, project_id: str, resource_type: str, resource_id: str) -> str:
        query = urlencode({"type": resource_type, "id": resource_id})
        path = f"/projects/{project_id}/resource-popout?{query}"
        base = self._frontend_base_url()
        if base:
            return f"{base}{path}"
        return path

    @staticmethod
    def _stable_sort_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Keep index assignment deterministic across runs. Prefer timestamp-ish
        fields when present, then fall back to id.
        """
        def sort_key(row: Dict[str, Any]) -> Tuple[str, str]:
            created = str(
                row.get("created_at")
                or row.get("linked_at")
                or row.get("added_at")
                or ""
            )
            row_id = str(row.get("id") or "")
            return (created, row_id)

        return sorted(rows, key=sort_key)

    @staticmethod
    def _resource_type_for_file(file_row: Dict[str, Any]) -> Optional[str]:
        file_type = str(file_row.get("type", "")).lower()
        # Only emit routes we can reliably render in ResourcePopout today.
        if "pdf" in file_type:
            return "pdf"
        return None

    def _file_reference_url(self, *, project_id: str, file_row: Dict[str, Any]) -> str:
        file_id = str(file_row.get("id", "")).strip()
        if not project_id or not file_id:
            return ""
        resource_type = self._resource_type_for_file(file_row)
        if not resource_type:
            return ""
        return self._resource_popout_url(
            project_id=project_id,
            resource_type=resource_type,
            resource_id=file_id,
        )

    def _linked_doc_url(self, *, doc_id: str) -> str:
        path = f"/regulation/{doc_id}"
        base = self._frontend_base_url()
        if base:
            return f"{base}{path}"
        return path

    def _build_reference_target_map(
        self, *, project_id: str, context: Optional[Dict[str, Any]] = None
    ) -> Dict[str, str]:
        if not project_id:
            return {}
        ctx = context if isinstance(context, dict) else self.get_project_context(project_id)
        targets: Dict[str, str] = {}

        def add_target(label: str, url: str) -> None:
            clean_label = label.strip().lower()
            clean_url = str(url or "").strip()
            if clean_label and clean_url:
                targets[clean_label] = clean_url

        def add_numbered_targets(prefix: str, idx: int, url: str) -> None:
            add_target(f"{prefix} {idx}", url)
            idx_word = self._int_to_word(idx)
            if idx_word:
                add_target(f"{prefix} {idx_word}", url)

        for idx, link in enumerate(ctx.get("links", []) or [], 1):
            add_numbered_targets("Link", idx, str((link or {}).get("url", "")).strip())

        for idx, file_row in enumerate(ctx.get("files", []) or [], 1):
            file_url = self._file_reference_url(
                project_id=project_id,
                file_row=file_row or {},
            )
            add_numbered_targets("File", idx, file_url)

        for idx, highlight in enumerate(ctx.get("highlights", []) or [], 1):
            highlight_id = str((highlight or {}).get("id", "")).strip()
            if not highlight_id:
                continue
            add_numbered_targets(
                "Highlight",
                idx,
                self._resource_popout_url(
                    project_id=project_id,
                    resource_type="highlight",
                    resource_id=highlight_id,
                ),
            )

        for idx, note in enumerate(ctx.get("notes", []) or [], 1):
            note_id = str((note or {}).get("id", "")).strip()
            if not note_id:
                continue
            add_numbered_targets(
                "Note",
                idx,
                self._resource_popout_url(
                    project_id=project_id, resource_type="note", resource_id=note_id
                ),
            )

        for idx, linked in enumerate(ctx.get("linked_documents", []) or [], 1):
            doc_id = str((linked or {}).get("doc_id", "")).strip()
            if not doc_id:
                continue
            add_numbered_targets("Linked", idx, self._linked_doc_url(doc_id=doc_id))

        return targets

    def linkify_reference_placeholders(
        self, *, content: str, project_id: str, context: Optional[Dict[str, Any]] = None
    ) -> str:
        """
        Rewrite plain reference placeholders (e.g. "Highlight 1", "Link two")
        into markdown links using project context mappings.
        """
        if not content or not content.strip() or not project_id:
            return content

        target_map = self._build_reference_target_map(project_id=project_id, context=context)
        if not target_map:
            return content

        pattern = re.compile(
            r"(?<!\[)\b(?P<prefix>Link|File|Highlight|Note|Linked)\s+"
            r"(?P<number>\d+|one|two|three|four|five|six|seven|eight|nine|ten|"
            r"eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b"
            r"(?!\]\()",
            flags=re.IGNORECASE,
        )

        def replace(match: re.Match[str]) -> str:
            label_text = match.group(0)
            prefix = match.group("prefix")
            number_token = match.group("number")
            number_value = self._number_word_to_int(number_token)
            if not number_value:
                return label_text
            key = f"{prefix} {number_value}".lower()
            target = target_map.get(key)
            if not target:
                alt_word = self._int_to_word(number_value)
                if alt_word:
                    target = target_map.get(f"{prefix} {alt_word}".lower())
            if not target:
                return label_text
            return f"[{label_text}]({target})"

        return pattern.sub(replace, content)

    def get_agent_instructions(
        self,
        agent_id: Optional[str] = None,
        agent_instructions_override: Optional[str] = None,
    ) -> str:
        """
        Return agent instructions. If override is provided, use it. Otherwise
        fetch from Supabase (column system_prompt) or use default.
        
        Args:
            agent_id: Optional agent ID for lookup.
            agent_instructions_override: If provided, returned as-is (caller e.g. API
                may have fetched from MongoDB or sent from frontend).
            
        Returns:
            Agent instructions string
        """
        if agent_instructions_override and agent_instructions_override.strip():
            logger.info("Using agent instructions from request/API")
            logger.info(f"Agent instructions: {agent_instructions_override.strip()}")
            return agent_instructions_override.strip()

        if not agent_id:
            agent_id = DOCUMENT_GENERATION_AGENT_ID
            logger.info(f"Using document generation agent: {agent_id}")

        try:
            # Supabase agents table uses "system_prompt" (not "instructions")
            response = self.supabase.from_("agents") \
                .select("system_prompt") \
                .eq("id", agent_id) \
                .single() \
                .execute()
            if response.data and response.data.get("system_prompt"):
                logger.info(f"Found agent instructions for {agent_id} (Supabase)")
                return str(response.data["system_prompt"]).strip()
        except Exception as e:
            logger.warning(f"Error fetching agent {agent_id} from Supabase, using default: {e}")

        return self.DEFAULT_AGENT_INSTRUCTIONS

    def _build_context_text(self, context: Dict[str, Any]) -> str:
        """
        Build a formatted context string from project data.
        
        Includes: Files (PDF, Doc, Code), Highlights, Notes,
        Linked Documents (Law - MCL/MAC), and Links (URLs + archive metadata).
        
        Args:
            context: Dictionary with files, highlights, notes, linked_documents, links
            
        Returns:
            Formatted context string
        """
        parts = []
        project_id = str(context.get("project_id", "")).strip()
        
        # Add files context (PDF, Doc, Code - uploaded files with AI-processed text)
        files = context.get("files", [])
        if files:
            parts.append("=== PROJECT FILES (PDF, Doc, Code, etc.) ===")
            for i, file in enumerate(files, 1):
                ftype = file.get("type", "file")
                parts.append(f"\n--- File {i}: {file['name']} (Type: {ftype}) ---")
                if project_id:
                    file_url = self._file_reference_url(
                        project_id=project_id,
                        file_row=file,
                    )
                    if file_url:
                        parts.append(f"Reference URL: {file_url}")
                ai_text = file.get("ai_text", "")
                if len(ai_text) > 5000:
                    ai_text = ai_text[:5000] + "\n[... content truncated for length ...]"
                parts.append(ai_text)
        
        # Add linked documents (Law - MCL/MAC sections)
        linked_docs = context.get("linked_documents", [])
        if linked_docs:
            parts.append("\n\n=== LINKED LAW / REGULATORY DOCUMENTS (MCL, MAC) ===")
            for i, doc in enumerate(linked_docs, 1):
                source = doc.get("source_type", "law")
                section = doc.get("section_number", "")
                parts.append(f"\n--- Linked {i}: {doc.get('title', 'Untitled')} (Source: {source}, Section: {section}) ---")
                if doc.get("doc_id"):
                    parts.append(f"Reference URL: {self._linked_doc_url(doc_id=str(doc.get('doc_id')))}")
                if doc.get("description"):
                    parts.append(f"Description: {doc['description']}")
                if doc.get("rule_start") or doc.get("rule_end"):
                    parts.append(f"Rule range: {doc.get('rule_start', '')} - {doc.get('rule_end', '')}")
        
        # Add links (URLs and archived web content metadata)
        links = context.get("links", [])
        if links:
            parts.append("\n\n=== PROJECT LINKS (URLs & Archived Pages) ===")
            for i, link in enumerate(links, 1):
                parts.append(f"\n--- Link {i}: {link.get('title', 'Untitled')} ---")
                external_url = str(link.get("url", "")).strip()
                parts.append(f"URL: {external_url}")
                if external_url:
                    parts.append(f"Reference URL: {external_url}")
                if link.get("archive_title"):
                    parts.append(f"Archived title: {link['archive_title']}")
                if link.get("archive_description"):
                    parts.append(f"Archived description: {link['archive_description']}")
                if link.get("archive_author"):
                    parts.append(f"Author: {link['archive_author']}")
                if link.get("archive_published_date"):
                    parts.append(f"Published: {link['archive_published_date']}")
        
        # Add highlights context
        highlights = context.get("highlights", [])
        if highlights:
            parts.append("\n\n=== HIGHLIGHTED PASSAGES ===")
            for i, highlight in enumerate(highlights, 1):
                tags_str = ", ".join(highlight.get("tags", [])) if highlight.get("tags") else "none"
                parts.append(f"\n--- Highlight {i} (Color: {highlight['color']}, Tags: {tags_str}) ---")
                if project_id and highlight.get("id"):
                    parts.append(
                        f"Reference URL: {self._resource_popout_url(project_id=project_id, resource_type='highlight', resource_id=str(highlight.get('id')))}"
                    )
                parts.append(f"Text: {highlight['text']}")
                if highlight.get("note"):
                    parts.append(f"Note: {highlight['note']}")
        
        # Add notes context
        notes = context.get("notes", [])
        if notes:
            parts.append("\n\n=== USER NOTES ===")
            for i, note in enumerate(notes, 1):
                parts.append(f"\n--- Note {i}: {note['title']} ---")
                if project_id and note.get("id"):
                    parts.append(
                        f"Reference URL: {self._resource_popout_url(project_id=project_id, resource_type='note', resource_id=str(note.get('id')))}"
                    )
                parts.append(note.get("content", ""))

        # Prepend instruction to use all sources when we have context
        if parts:
            intro = (
                "Use ALL of the following sources when generating the document. "
                "Cite or reference them where relevant (e.g. 'per File 1', 'as noted in Highlight 2', 'see Link 3', 'from Note 1'). "
                "When a 'Reference URL' is provided for an item, cite it as a markdown link such as [Highlight 1](Reference URL). "
                "Do not ignore any section below; incorporate material from files, linked law docs, links, highlights, and notes as appropriate."
            )
            parts.insert(0, intro)
            parts.insert(1, "")

        return "\n".join(parts) if parts else "No project context available."

    # System-level instructions appended when the user is editing an existing document.
    MODIFICATION_SYSTEM_ADDENDUM = (
        "\n\n--- IMPORTANT: DOCUMENT MODIFICATION MODE ---\n"
        "The user already has a document and is asking you to make a SPECIFIC change.\n"
        "Rules you MUST follow:\n"
        "1. Return the COMPLETE document in full — do NOT omit or summarise any section.\n"
        "2. ONLY change the part the user explicitly asks about. Keep EVERYTHING else exactly as-is.\n"
        "3. Do NOT rewrite, rephrase, restructure, or 'improve' sections the user did not mention.\n"
        "4. Preserve the original Markdown formatting, headings, lists, and citations.\n"
        "5. If the user says 'change the conclusion', edit ONLY the conclusion and return the rest untouched.\n"
    )

    def _build_prompt(
        self,
        agent_instructions: str,
        context_text: str,
        user_message: str,
        existing_content: Optional[str] = None
    ) -> List[Dict[str, str]]:
        """
        Build the prompt messages for the LLM.
        
        Args:
            agent_instructions: The system instructions for the agent
            context_text: Formatted project context
            user_message: The user's request
            existing_content: Existing document content if updating
            
        Returns:
            List of message dictionaries for the OpenAI API
        """
        is_modification = bool(existing_content and existing_content.strip())

        # For modifications, append strict "only-edit-what-was-asked" rules
        system_content = agent_instructions
        if is_modification:
            system_content += self.MODIFICATION_SYSTEM_ADDENDUM

        messages = [
            {
                "role": "system",
                "content": system_content
            }
        ]
        
        # Build user message with context
        user_content_parts = []
        
        # Add context
        if context_text and context_text != "No project context available.":
            user_content_parts.append(
                "Here are ALL attached project sources. You MUST use and cite from these when generating the document: "
                "project files (PDF, Doc, Code), linked law/regulatory documents (MCL/MAC), project links (URLs and archives), "
                "highlighted passages, and user notes. Use each item's provided 'Reference URL' for markdown citations "
                "(e.g. [Highlight 2](...)). Weave in citations where appropriate (e.g. 'per File 1', 'as noted in Highlight 2', 'see Link 3').\n\n"
                f"{context_text}"
            )
        
        # Add existing content if this is a modification
        if is_modification:
            user_content_parts.append(
                "\n\n=== CURRENT DOCUMENT (DO NOT REWRITE — EDIT IN PLACE) ===\n"
                "Below is the user's current document. Return it in FULL with ONLY the "
                "requested change applied. Every section, paragraph, and sentence that the "
                "user did NOT ask to change must appear exactly as-is.\n\n"
                f"{existing_content}"
            )
        
        # Add user's request
        if is_modification:
            user_content_parts.append(
                f"\n\n=== REQUESTED CHANGE ===\n{user_message}\n\n"
                "Remember: apply ONLY this change. Output the entire document with this "
                "single change incorporated. Do not alter anything else."
            )
        else:
            user_content_parts.append(f"\n\n=== USER REQUEST ===\n{user_message}")
        
        messages.append({
            "role": "user",
            "content": "\n".join(user_content_parts)
        })
        
        return messages

    def generate_content(
        self,
        document_id: str,
        user_message: str,
        agent_id: Optional[str] = None
    ) -> Tuple[str, bool]:
        """
        Generate or update document content.
        
        Args:
            document_id: The UUID of the document to generate/update
            user_message: The user's instructions for what to generate
            agent_id: Optional agent ID for custom instructions
            
        Returns:
            Tuple of (generated_content, is_update)
            
        Raises:
            DocumentNotFoundError: If document doesn't exist
            DocumentGenerationError: If generation fails
        """
        # 1. Fetch the document
        document = self.get_document(document_id)
        project_id = document.get("project_id")
        existing_content = document.get("content", "")
        is_update = bool(existing_content and existing_content.strip())
        
        logger.info(
            f"Generating content for document {document_id} "
            f"(project: {project_id}, is_update: {is_update})"
        )
        
        # 2. Fetch project context
        context = self.get_project_context(project_id)
        context_text = self._build_context_text(context)
        
        # 3. Fetch agent instructions
        agent_instructions = self.get_agent_instructions(agent_id)
        
        # 4. Build prompt
        messages = self._build_prompt(
            agent_instructions=agent_instructions,
            context_text=context_text,
            user_message=user_message,
            existing_content=existing_content if is_update else None
        )
        
        # 5. Generate content with OpenAI
        try:
            response = self.openai.chat.completions.create(
                model="gpt-4o",
                messages=messages,
                temperature=0.7,
                max_tokens=8000
            )
            
            generated_content = response.choices[0].message.content
            
            # Sanitize content (remove null bytes etc.)
            generated_content = generated_content.replace('\x00', '')
            generated_content = self.linkify_reference_placeholders(
                content=generated_content,
                project_id=project_id,
                context=context,
            )
            
            logger.info(
                f"Generated content for document {document_id}: "
                f"{len(generated_content)} characters"
            )
            
            return generated_content, is_update
            
        except Exception as e:
            logger.error(f"Error generating content for document {document_id}: {e}")
            raise DocumentGenerationError(f"Failed to generate content: {e}")

    def stream_content(
        self,
        document_id: str,
        user_message: str,
        agent_id: Optional[str] = None,
        agent_instructions: Optional[str] = None,
    ) -> Generator[str, None, None]:
        """
        Stream generated content chunk by chunk (no save).
        
        Yields content deltas from OpenAI. Caller is responsible for saving
        via save_document_content and save_message after stream completes.
        
        Args:
            document_id: The UUID of the document
            user_message: The user's instructions
            agent_id: Optional agent ID (used if agent_instructions not provided)
            agent_instructions: Optional instructions; when provided, used instead of fetching by agent_id
            
        Yields:
            Content chunks (strings)
            
        Raises:
            DocumentNotFoundError: If document doesn't exist
            DocumentGenerationError: If stream fails
        """
        document = self.get_document(document_id)
        project_id = document.get("project_id")
        existing_content = document.get("content", "")
        is_update = bool(existing_content and existing_content.strip())

        context = self.get_project_context(project_id)
        context_text = self._build_context_text(context)
        instructions = self.get_agent_instructions(
            agent_id,
            agent_instructions_override=agent_instructions,
        )
        messages = self._build_prompt(
            agent_instructions=instructions,
            context_text=context_text,
            user_message=user_message,
            existing_content=existing_content if is_update else None
        )

        try:
            stream = self.openai.chat.completions.create(
                model="gpt-4o",
                messages=messages,
                temperature=0.7,
                max_tokens=8000,
                stream=True
            )
            for chunk in stream:
                if chunk.choices and len(chunk.choices) > 0:
                    delta = chunk.choices[0].delta
                    if delta and delta.content:
                        content = delta.content.replace('\x00', '')
                        if content:
                            yield content
        except Exception as e:
            logger.error(f"Error streaming content for document {document_id}: {e}")
            raise DocumentGenerationError(f"Failed to stream content: {e}")

    def save_document_content(
        self,
        document_id: str,
        content: str,
        status: str = "draft"
    ) -> Dict[str, Any]:
        """
        Save generated content to the document.
        
        Args:
            document_id: The UUID of the document
            content: The content to save
            status: Document status (draft, published, etc.)
            
        Returns:
            Updated document data
            
        Raises:
            DocumentGenerationError: If save fails
        """
        try:
            # Calculate word count
            word_count = len(content.strip().split()) if content else 0
            
            # Supabase sync client: update().eq() returns SyncFilterRequestBuilder
            # which does not support .select() - use execute() then refetch
            self.supabase.from_("project_documents") \
                .update({
                    "content": content,
                    "status": status,
                    "word_count": word_count,
                    "updated_at": datetime.now(timezone.utc).isoformat()
                }) \
                .eq("id", document_id) \
                .execute()
            
            # Refetch the updated document to return
            updated_doc = self.get_document(document_id)
            updated_doc["word_count"] = word_count
            updated_doc["content"] = content
            updated_doc["status"] = status
            
            logger.info(f"Saved content to document {document_id}: {word_count} words")
            return updated_doc
            
        except DocumentGenerationError:
            raise
        except Exception as e:
            logger.error(f"Error saving document {document_id}: {e}")
            raise DocumentGenerationError(f"Failed to save document: {e}")

    def generate_and_save(
        self,
        document_id: str,
        user_message: str,
        agent_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Generate content and save it to the document.
        
        This is the main entry point for document generation.
        
        Args:
            document_id: The UUID of the document
            user_message: The user's instructions
            agent_id: Optional agent ID for custom instructions
            
        Returns:
            Dictionary with document info and generated content
        """
        # Generate content
        content, is_update = self.generate_content(
            document_id=document_id,
            user_message=user_message,
            agent_id=agent_id
        )
        
        # Save content
        updated_doc = self.save_document_content(
            document_id=document_id,
            content=content
        )
        
        return {
            "document_id": updated_doc["id"],
            "project_id": updated_doc["project_id"],
            "title": updated_doc["title"],
            "content": content,
            "status": updated_doc["status"],
            "word_count": updated_doc["word_count"],
            "is_update": is_update,
            "updated_at": updated_doc["updated_at"]
        }

    def save_message(
        self,
        document_id: str,
        role: str,
        content: str
    ) -> None:
        """
        Save a message to the document's message history.
        
        Supabase sync client insert() does not support .select() - use execute() only.
        
        Args:
            document_id: The UUID of the document
            role: Message role ('user' or 'assistant')
            content: Message content
        """
        try:
            self.supabase.from_("project_document_messages") \
                .insert({
                    "document_id": document_id,
                    "role": role,
                    "content": content
                }) \
                .execute()
            logger.info(f"Saved {role} message for document {document_id}")
        except Exception as e:
            logger.error(f"Error saving message for document {document_id}: {e}")

    def get_document_messages(self, document_id: str) -> List[Dict[str, Any]]:
        """
        Get all messages for a document.
        
        Args:
            document_id: The UUID of the document
            
        Returns:
            List of message dictionaries ordered by created_at
        """
        try:
            response = self.supabase.from_("project_document_messages") \
                .select("*") \
                .eq("document_id", document_id) \
                .order("created_at", desc=False) \
                .execute()
            
            return response.data or []
            
        except Exception as e:
            logger.error(f"Error fetching messages for document {document_id}: {e}")
            return []

    def _markdown_to_reportlab_xml(self, text: str) -> str:
        """Convert inline markdown (bold, italic, links) to ReportLab Paragraph XML."""
        if text is None:
            return ""
        s = str(text)
        if not s:
            return ""
        import re
        # Escape XML entities first
        s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        # Links: [text](url) -> <a href="url">text</a>
        s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2">\1</a>', s)
        # Bold ** or __
        s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
        s = re.sub(r"__(.+?)__", r"<b>\1</b>", s)
        # Italic * or _
        s = re.sub(r"\*(.+?)\*", r"<i>\1</i>", s)
        s = re.sub(r"_(.+?)_", r"<i>\1</i>", s)
        # Inline code `x` -> <font name="Courier" size="10">x</font>
        s = re.sub(r"`([^`]+)`", r'<font name="Courier" size="10">\1</font>', s)
        return s

    def _parse_markdown_blocks(self, content: str) -> List[Dict[str, Any]]:
        """Parse markdown into blocks: heading, list, code, blockquote, paragraph."""
        import re
        blocks: List[Dict[str, Any]] = []
        lines = content.split("\n")
        i = 0
        while i < len(lines):
            line = lines[i]
            stripped = line.strip()
            if not stripped:
                i += 1
                continue
            # Heading
            if stripped.startswith("# "):
                blocks.append({"type": "h1", "text": stripped[2:].strip()})
                i += 1
                continue
            if stripped.startswith("## "):
                blocks.append({"type": "h2", "text": stripped[3:].strip()})
                i += 1
                continue
            if stripped.startswith("### "):
                blocks.append({"type": "h3", "text": stripped[4:].strip()})
                i += 1
                continue
            # Horizontal rule
            if stripped in ("---", "***", "___"):
                blocks.append({"type": "hr"})
                i += 1
                continue
            # Fenced code block
            if stripped.startswith("```"):
                lang = stripped[3:].strip()
                code_lines = []
                i += 1
                while i < len(lines) and not lines[i].strip().startswith("```"):
                    code_lines.append(lines[i])
                    i += 1
                if i < len(lines):
                    i += 1
                blocks.append({"type": "code", "text": "\n".join(code_lines)})
                continue
            # Blockquote
            if stripped.startswith("> "):
                quote_lines = []
                while i < len(lines) and lines[i].strip().startswith("> "):
                    quote_lines.append(lines[i].strip()[2:].strip())
                    i += 1
                blocks.append({"type": "blockquote", "text": " ".join(quote_lines)})
                continue
            # Unordered list
            if re.match(r"^[-*]\s+", stripped) or re.match(r"^\d+\.\s+", stripped):
                list_items = []
                is_ordered = False
                while i < len(lines):
                    ln = lines[i]
                    m_ul = re.match(r"^[-*]\s+(.*)", ln.strip())
                    m_ol = re.match(r"^(\d+)\.\s+(.*)", ln.strip())
                    if m_ul:
                        list_items.append(("bullet", m_ul.group(1)))
                        i += 1
                    elif m_ol:
                        list_items.append(("ordered", m_ol.group(2)))
                        is_ordered = True
                        i += 1
                    elif ln.strip() == "":
                        i += 1
                        break
                    else:
                        break
                blocks.append({"type": "list", "items": list_items, "ordered": is_ordered})
                continue
            # Paragraph: collect consecutive non-special lines
            para_lines = []
            while i < len(lines):
                ln = lines[i]
                st = ln.strip()
                if not st:
                    i += 1
                    break
                if st.startswith("# ") or st.startswith("## ") or st.startswith("### "):
                    break
                if st in ("---", "***", "___") or st.startswith("```") or st.startswith("> "):
                    break
                if re.match(r"^[-*]\s+", st) or re.match(r"^\d+\.\s+", st):
                    break
                para_lines.append(st)
                i += 1
            if para_lines:
                blocks.append({"type": "paragraph", "text": " ".join(para_lines)})
                continue
            i += 1
        return blocks

    def export_to_pdf(self, document_id: str) -> bytes:
        """
        Export a document to PDF format with markdown-aware formatting
        (headings, lists, code blocks, blockquotes, bold/italic/links) to match the frontend.
        """
        try:
            from reportlab.lib.pagesizes import letter
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
            from reportlab.lib.units import inch
            from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
            from reportlab.lib.enums import TA_JUSTIFY
        except ImportError:
            raise DocumentGenerationError(
                "PDF export requires reportlab. Install it with: pip install reportlab"
            )

        document = self.get_document(document_id)
        title = document.get("title", "Untitled Document")
        content = document.get("content", "")
        # Ensure str; DB or JSON can sometimes return other types
        title = str(title) if title is not None else "Untitled Document"
        content = str(content) if content is not None else ""

        if not content:
            raise DocumentGenerationError("Cannot export empty document")

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=72,
            leftMargin=72,
            topMargin=72,
            bottomMargin=72,
        )

        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "DocTitle",
            parent=styles["Heading1"],
            fontSize=18,
            spaceAfter=24,
            spaceBefore=0,
        )
        body_style = ParagraphStyle(
            "Body",
            parent=styles["Normal"],
            fontSize=11,
            leading=14,
            alignment=TA_JUSTIFY,
            spaceAfter=10,
            leftIndent=0,
        )
        h1_style = ParagraphStyle(
            "H1",
            parent=styles["Heading1"],
            fontSize=16,
            spaceBefore=16,
            spaceAfter=8,
        )
        h2_style = ParagraphStyle(
            "H2",
            parent=styles["Heading2"],
            fontSize=14,
            spaceBefore=14,
            spaceAfter=6,
        )
        h3_style = ParagraphStyle(
            "H3",
            parent=styles["Heading3"],
            fontSize=12,
            spaceBefore=12,
            spaceAfter=4,
        )
        code_style = ParagraphStyle(
            "CodeBlock",
            parent=styles["Code"],
            fontSize=9,
            leading=11,
            leftIndent=20,
            rightIndent=20,
            backColor="#f5f5f5",
            spaceBefore=8,
            spaceAfter=8,
            borderPadding=6,
        )
        blockquote_style = ParagraphStyle(
            "Blockquote",
            parent=styles["Normal"],
            fontSize=11,
            leftIndent=24,
            rightIndent=24,
            spaceAfter=8,
            borderPadding=4,
            backColor="#f9f9f9",
        )
        list_item_style = ParagraphStyle(
            "ListItem",
            parent=styles["Normal"],
            fontSize=11,
            leading=13,
            spaceAfter=2,
            leftIndent=0,
        )

        story: List[Any] = []
        story.append(Paragraph(self._markdown_to_reportlab_xml(title), title_style))
        story.append(Spacer(1.0, 0.2 * inch))

        blocks = self._parse_markdown_blocks(content)
        for block in blocks:
            btype = block.get("type")
            if btype == "h1":
                story.append(
                    Paragraph(self._markdown_to_reportlab_xml(str(block.get("text", ""))), h1_style)
                )
            elif btype == "h2":
                story.append(
                    Paragraph(self._markdown_to_reportlab_xml(str(block.get("text", ""))), h2_style)
                )
            elif btype == "h3":
                story.append(
                    Paragraph(self._markdown_to_reportlab_xml(str(block.get("text", ""))), h3_style)
                )
            elif btype == "hr":
                story.append(Spacer(1.0, 0.15 * inch))
            elif btype == "code":
                code_text = str(block.get("text", "")).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")
                story.append(Paragraph(code_text, code_style))
            elif btype == "blockquote":
                story.append(
                    Paragraph(
                        self._markdown_to_reportlab_xml(str(block.get("text", ""))),
                        blockquote_style,
                    )
                )
            elif btype == "list":
                items = block.get("items", [])
                ordered = block.get("ordered", False)
                for idx, (_kind, item_text) in enumerate(items, 1):
                    prefix = f"{idx}. " if ordered else "• "
                    p = Paragraph(
                        prefix + self._markdown_to_reportlab_xml(str(item_text)),
                        list_item_style,
                    )
                    story.append(p)
                if items:
                    story.append(Spacer(1.0, 0.08 * inch))
            elif btype == "paragraph":
                xml = self._markdown_to_reportlab_xml(str(block.get("text", "")))
                story.append(Paragraph(xml, body_style))

        try:
            doc.build(story)
        except Exception as e:
            logger.exception(f"Error building PDF for document {document_id}: {e}")
            raise DocumentGenerationError(f"Failed to build PDF: {e}")

        buffer.seek(0)
        return buffer.getvalue()
