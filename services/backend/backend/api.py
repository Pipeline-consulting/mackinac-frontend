import hashlib
import io
import asyncio
import logging
import math
import os
import re
import sys
import time
import uuid
import warnings
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from bson import ObjectId
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pinecone import Pinecone
from pymongo import MongoClient
from supabase import create_client

from backend.chat_module import (
    AgentChatResponseGenerator,
    ChatResponseGenerator,
)
from backend.document_generator import (
    DOCUMENT_GENERATION_AGENT_ID,
    DocumentGenerationError,
    DocumentGenerator,
    DocumentNotFoundError,
)
from backend.document_prompt_manager import DocumentPromptManager
from backend.file_processor import FileProcessor
from backend.model_selection import (
    build_dspy_lm_for_model,
    get_default_openai_model,
    normalize_chat_model_name,
)
from backend.models import (
    Agent,
    AgentChatRequest,
    AgentChatResponse,
    AgentConversationSummary,
    AgentConversationsResponse,
    AgentRequest,
    AgentsResponse,
    AgentUpdateRequest,
    BureauItem,
    ChapterItem,
    ChatRequest,
    ChatResponse,
    CommentaryAgent,
    CommentaryAgentRequest,
    CommentaryAgentsResponse,
    CommentaryAgentUpdateRequest,
    CommentaryCache,
    CommentaryCacheResponse,
    CommentaryResult,
    ConversationMessage,
    DepartmentItem,
    Document,
    DocumentChatRequest,
    DocumentChatResponse,
    DocumentCommentaryResponse,
    DocumentExportRequest,
    DocumentGenerateRequest,
    DocumentGenerateResponse,
    DocumentsFilterRequest,
    DocumentsResponse,
    DocumentSaveRequest,
    DocumentSummaryResponse,
    DropdownFilterRequest,
    DropdownResponse,
    FeedChatRequest,
    FeedChatResponse,
    ProcessFileRequest,
    PromptTemplate,
    PromptTemplateRequest,
    PromptTemplatesResponse,
    PromptTemplateUpdateRequest,
    PromptTemplateWithResults,
    QAQuestion,
    QAQuestionRequest,
    QAQuestionsResponse,
    QAQuestionUpdateRequest,
    QATestExecutionRequest,
    QATestExecutionResponse,
    RuleItem,
    SectionItem,
    ShareConversationResponse,
    Source,
    SourcesResponse,
    StatuteItem,
)
from backend.prompt_manager import PromptManager
from backend.qa_manager import QAManager
from backend.search_tools import SearchTools
from backend.signatures import (
    AgentDocumentSummarizer,
    CommentaryGenerator,
    DocumentQuestionCollector,
    DocumentSummarizer,
    FeedChatWithDocument,
    QueryAnalysis,
    QueryRewriter,
    SimpleChatResponse,
)
from backend.assistant.router import build_assistant_router
from backend.assistant.service import ProjectAssistantService
from backend.rendering.router import build_rendering_router
from backend.rendering.service import ArchiveRenderService
from backend.tasks.repository import TasksRepository
from backend.tasks.router import build_internal_tasks_router, build_tasks_router
from backend.tasks.worker_dispatcher import TaskWorkerDispatcher
from backend.test_execution_manager import TestExecutionManager
from backend.upload_processing import (
    ALLOWED_FILE_EXTENSIONS,
    CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS,
    CHAT_UPLOADS_BUCKET,
    process_uploaded_files,
    refresh_file_context_signed_urls,
    save_uploaded_files,
    summarize_file_bytes_with_openai,
)
from backend.vector_store import VectorStore

# Fix Windows console encoding for Unicode characters (emojis)
if sys.platform == "win32":
    # Wrap stdout/stderr to handle Unicode on Windows
    if hasattr(sys.stdout, "buffer"):
        sys.stdout = io.TextIOWrapper(
            sys.stdout.buffer, encoding="utf-8", errors="replace", line_buffering=True
        )
    if hasattr(sys.stderr, "buffer"):
        sys.stderr = io.TextIOWrapper(
            sys.stderr.buffer, encoding="utf-8", errors="replace", line_buffering=True
        )


# Configure logging with platform-aware encoding
class SafeStreamHandler(logging.StreamHandler):
    """Stream handler that safely handles Unicode on Windows."""

    def emit(self, record):
        try:
            msg = self.format(record)
            stream = self.stream
            if sys.platform == "win32":
                # On Windows, ensure UTF-8 encoding
                if hasattr(stream, "buffer"):
                    stream.buffer.write(msg.encode("utf-8", errors="replace"))
                    stream.buffer.write(self.terminator.encode("utf-8"))
                else:
                    stream.write(msg)
                    stream.write(self.terminator)
            else:
                # On Mac/Linux, use normal behavior
                stream.write(msg + self.terminator)
            self.flush()
        except Exception:
            self.handleError(record)


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=[
        SafeStreamHandler(sys.stdout),  # Console output with safe encoding
        logging.FileHandler("app.log", encoding="utf-8"),  # File output with UTF-8
    ],
)

# Suppress DSPy streaming cleanup errors for production
logging.getLogger("anyio._backends._asyncio").setLevel(logging.ERROR)
warnings.filterwarnings("ignore", message=".*cancel scope.*different task.*")

# Test logging configuration
logger = logging.getLogger(__name__)
logger.info("🔧 Logging configuration initialized successfully")

# Create separate logger for summary operations
summary_logger = logging.getLogger("summary_operations")
summary_logger.setLevel(logging.INFO)
summary_logger.propagate = False  # Don't propagate to root logger

os.environ["DSPY_CACHEDIR"] = "/tmp/dspy_cache"
import dspy  # noqa: E402
import dspy.streaming  # noqa: E402

# Load environment variables
load_dotenv()

# Initialize FastAPI app
app = FastAPI(title="Mackinac Research API", version="1.0.0")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "*",  # Wildcard not allowed with allow_credentials=True
        "0.0.0.0",
        "http://localhost:8080",  # Your frontend development server
        "http://localhost:3000",  # Common React dev server port
        "http://127.0.0.1:8080",  # Alternative localhost format
        "http://127.0.0.1:3000",  # Alternative localhost format
        "https://mackinac-research-api-production.up.railway.app",  # Your production API
        "http://l337.aliirz.com",  # Additional allowed origin
        "https://l337.aliirz.com",  # Additional allowed origin
        "https://mackinac-center.pipeline.app",  # Production frontend
        "https://research.mackinac.org",  # Production frontend
        # Add your production frontend URL here when you deploy it
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Vector store will be initialized dynamically based on source_id
# Remove the global vector_store initialization

# Initialize MongoDB for conversation storage
mongo_client = MongoClient(os.getenv("MONGO_CONN"))
db = mongo_client[os.getenv("MONGO_DB_NAME", "mackinac")]
mackinac_research_main_collection = db[
    os.getenv("MACKINAC_RESEARCH_MAIN_COLLECTION", "mackinac_research_docs")
]
conversations_collection = db.conversations
agents_collection = db.agents
commentary_agents_collection = db.commentary_agents
commentary_cache_collection = db.commentary_cache


def ensure_conversation_indexes() -> None:
    """Ensure indexes for conversation list queries."""
    try:
        conversations_collection.create_index(
            [("user_id", 1), ("last_updated", -1)],
            name="idx_conversations_user_last_updated",
        )
        conversations_collection.create_index(
            [("user_id", 1), ("source_id", 1), ("last_updated", -1)],
            name="idx_conversations_user_source_last_updated",
        )
        conversations_collection.create_index(
            [("user_id", 1), ("source_id", 1), ("doc_id", 1), ("last_updated", -1)],
            name="idx_conversations_user_source_doc_last_updated",
        )
        conversations_collection.create_index(
            [("conversation_id", 1), ("is_shared", 1)],
            name="idx_conversations_share_lookup",
        )
    except Exception as index_error:
        logger.warning(f"Unable to ensure conversation indexes: {index_error}")


ensure_conversation_indexes()

# Initialize prompt manager with shared database connection
prompt_manager = PromptManager(db=db)
document_prompt_manager = DocumentPromptManager(db=db)

# Initialize Q&A managers
qa_manager = QAManager(db=db)
test_execution_manager = TestExecutionManager(db=db)
file_processor = FileProcessor()

# Initialize document generator for project document generation
try:
    document_generator = DocumentGenerator()
    logger.info("Document generator initialized successfully")
except Exception as e:
    logger.warning(
        f"Document generator initialization failed: {e}. Document generation endpoints will be unavailable."
    )
    document_generator = None

if document_generator is not None:
    try:
        project_assistant_service = ProjectAssistantService(document_generator)
        app.include_router(build_assistant_router(project_assistant_service))
        logger.info("✅ Project assistant router mounted")
    except Exception as e:
        logger.warning(f"Project assistant router initialization failed: {e}")
        project_assistant_service = None
else:
    project_assistant_service = None

# MongoDB collection for document chat sessions (persistent, keyed by document_id)
document_chats_collection = db.document_chats
logger.info("✅ MongoDB document_chats collection initialized")

# Tasks domain is backed by Supabase (MAK-40/48) and isolated from legacy Mongo flows.
supabase_url = os.getenv("SUPABASE_URL")
supabase_key = os.getenv("SUPABASE_KEY")
if not supabase_url or not supabase_key:
    logger.warning("⚠️ SUPABASE_URL/SUPABASE_KEY missing; tasks router will be unavailable")
else:
    supabase_client = create_client(supabase_url, supabase_key)
    tasks_repository = TasksRepository(supabase=supabase_client)
    tasks_worker_dispatcher = TaskWorkerDispatcher(
        repository=tasks_repository,
        worker_url=os.getenv("TASKS_WORKER_URL"),
    )
    app.include_router(
        build_tasks_router(
            repository=tasks_repository, execution_service=tasks_worker_dispatcher
        )
    )
    app.include_router(
        build_internal_tasks_router(
            repository=tasks_repository, execution_service=tasks_worker_dispatcher
        )
    )

    try:
        archive_render_service = ArchiveRenderService(supabase=supabase_client)
        app.include_router(build_rendering_router(archive_render_service))
        logger.info("✅ URL rendering router mounted (POST /projects/render-url)")
    except Exception as e:
        logger.warning(f"URL rendering router initialization failed: {e}")

# Initialize Pinecone client once at startup
pinecone_client = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))


# Initialize default LLM
llm = build_dspy_lm_for_model(get_default_openai_model(), logger=logger)
dspy.configure(lm=llm)


# Database and utility functions
def get_conversation_history(
    user_id: str, conversation_id: str, limit: int = 10
) -> List[ConversationMessage]:
    """Retrieve conversation history from MongoDB (legacy function for backward compatibility)."""
    try:
        conversation = conversations_collection.find_one(
            {"conversation_id": conversation_id, "user_id": user_id}
        )

        if not conversation:
            return []

        messages = conversation.get("messages", [])
        return [ConversationMessage(**msg) for msg in messages[-limit:]]
    except Exception as e:
        print(f"Error retrieving conversation history: {e}")
        return []


def get_conversation_history_with_summaries(
    user_id: str, conversation_id: str, limit: int = 10, summarize_threshold: int = 10
) -> Tuple[str, bool]:
    """
    Retrieve conversation history from MongoDB with smart summarization.
    Returns: (formatted_history_text, should_trigger_summarization)
    """
    try:
        conversation = conversations_collection.find_one(
            {"conversation_id": conversation_id, "user_id": user_id}
        )

        if not conversation:
            return "No previous conversation.", False

        messages = conversation.get("messages", [])
        total_messages = len(messages)

        if total_messages == 0:
            return "No previous conversation.", False

        summaries = conversation.get("summaries", [])

        summarized_count = 0
        summary_text = ""
        if summaries:
            # Sort summaries by end_index to process in order
            sorted_summaries = sorted(
                summaries, key=lambda s: s.get("message_end_index", 0)
            )

            # If more than 5 summaries exist, only use the latest 5
            max_summaries = 5
            if len(sorted_summaries) > max_summaries:
                # Use only the latest 5 summaries
                sorted_summaries = sorted_summaries[-max_summaries:]
                summary_logger.info(
                    f"[HISTORY] Found {len(summaries)} summaries, using latest {max_summaries}"
                )

            # Get the earliest and latest summary indices
            earliest_summary = sorted_summaries[0]
            latest_summary = sorted_summaries[-1]

            # The summarized_count should be based on the earliest summary we're using
            # This tells us how many messages are covered by summaries
            earliest_start = earliest_summary.get("message_start_index", 0)
            latest_end = latest_summary.get("message_end_index", 0)

            # Combine all selected summaries into one text
            summary_parts = []
            for summary in sorted_summaries:
                start_idx = summary.get("message_start_index", 0)
                end_idx = summary.get("message_end_index", 0)
                summary_content = summary.get("summary", "")
                if summary_content:
                    summary_parts.append(
                        f"**Summary of messages {start_idx}-{end_idx}:**\n{summary_content}"
                    )

            summary_text = "\n\n".join(summary_parts)
            summarized_count = (
                latest_end  # Use latest end to know how many messages are summarized
            )

            summary_logger.info(
                f"[HISTORY] Using {len(sorted_summaries)} summaries covering messages {earliest_start}-{latest_end}"
            )
            summary_logger.info(
                f"[HISTORY] Combined summary length: {len(summary_text)} characters"
            )
        else:
            summary_logger.info(
                f"[HISTORY] No summaries found - using full message history"
            )

        unsummarized_messages = messages[summarized_count:]
        recent_messages_needed = min(limit, len(unsummarized_messages))

        summary_logger.info(
            f"[HISTORY] Total messages: {total_messages}, Summarized: {summarized_count}, Unsummarized: {len(unsummarized_messages)}"
        )
        summary_logger.info(
            f"[HISTORY] Including {recent_messages_needed} recent unsummarized messages in history"
        )

        history_parts = []

        if summary_text:
            history_parts.append(f"[Previous conversation summary: {summary_text}]")

        if recent_messages_needed > 0:
            recent_messages = unsummarized_messages[-recent_messages_needed:]
            for msg in recent_messages:
                role = msg.get("role", "unknown").title()
                content = msg.get("content", "")
                history_parts.append(f"{role}: {content}")

        should_summarize = (
            total_messages >= summarize_threshold
            and total_messages - summarized_count >= summarize_threshold
        )

        if should_summarize:
            summary_logger.info(
                f"[HISTORY] ✅ Summarization should be triggered (total: {total_messages}, threshold: {summarize_threshold})"
            )
        else:
            summary_logger.debug(
                f"[HISTORY] Summarization not needed (total: {total_messages}, summarized: {summarized_count})"
            )

        history_text = (
            "\n".join(history_parts) if history_parts else "No previous conversation."
        )
        summary_logger.info(
            f"[HISTORY] Final history text length: {len(history_text)} characters"
        )
        return history_text, should_summarize

    except Exception as e:
        print(f"Error retrieving conversation history: {e}")
        return "No previous conversation.", False


def summarize_conversation_chunk(
    messages: List[Dict], start_index: int, end_index: int
) -> str:
    """Summarize a chunk of conversation messages using OpenAI directly."""
    try:
        from openai import OpenAI

        summary_logger.info(
            f"[SUMMARIZE] Starting summarization for messages {start_index} to {end_index}"
        )
        summary_logger.info(
            f"[SUMMARIZE] Total messages to summarize: {end_index - start_index}"
        )

        conversation_text = ""
        for msg in messages[start_index:end_index]:
            role = msg.get("role", "unknown")
            content = msg.get("content", "")
            conversation_text += f"{role.title()}: {content}\n"

        summary_logger.info(
            f"[SUMMARIZE] Conversation text length: {len(conversation_text)} characters"
        )
        summary_logger.info(f"[SUMMARIZE] Calling OpenAI API for summarization...")

        client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

        response = client.chat.completions.create(
            model=os.getenv("LLM_MODEL", "gpt-4o-mini").replace("openai/", ""),
            messages=[
                {
                    "role": "system",
                    "content": "You are a helpful assistant that summarizes conversation threads. Create a concise summary that captures the main topics, key questions asked, important answers provided, and any critical context that should be remembered for future messages in this conversation.",
                },
                {
                    "role": "user",
                    "content": f"Please summarize the following conversation:\n\n{conversation_text}",
                },
            ],
            temperature=0.7,
            max_tokens=500,
        )

        summary = response.choices[0].message.content.strip()

        summary_logger.info(
            f"[SUMMARIZE] ✅ Summary generated successfully using OpenAI"
        )
        summary_logger.info(f"[SUMMARIZE] Summary length: {len(summary)} characters")
        summary_logger.info(f"[SUMMARIZE] Summary preview: {summary[:200]}...")

        return summary
    except Exception as e:
        summary_logger.error(
            f"[SUMMARIZE] ❌ ERROR summarizing conversation chunk: {e}"
        )
        summary_logger.error(f"[SUMMARIZE] Error details: {str(e)}", exc_info=True)
        print(f"Error summarizing conversation chunk: {e}")
        return ""


def save_conversation_summary(
    user_id: str,
    conversation_id: str,
    summary: str,
    message_start_index: int,
    message_end_index: int,
):
    """Save a conversation summary to the database."""
    try:
        summary_logger.info(f"[SAVE] Attempting to save summary to database")
        summary_logger.info(f"[SAVE] User ID: {user_id}")
        summary_logger.info(f"[SAVE] Conversation ID: {conversation_id}")
        summary_logger.info(
            f"[SAVE] Message range: {message_start_index} to {message_end_index}"
        )

        summary_entry = {
            "summary": summary,
            "message_start_index": message_start_index,
            "message_end_index": message_end_index,
            "timestamp": datetime.now(timezone.utc),
        }

        summary_logger.info(
            f"[SAVE] Summary entry created with timestamp: {summary_entry['timestamp']}"
        )

        result = conversations_collection.update_one(
            {"conversation_id": conversation_id, "user_id": user_id},
            {
                "$push": {"summaries": summary_entry},
                "$set": {"last_summarized_at": datetime.now(timezone.utc)},
            },
        )

        if result.modified_count > 0:
            summary_logger.info(f"[SAVE] ✅ SUCCESS: Summary saved to database")
            summary_logger.info(f"[SAVE] Modified count: {result.modified_count}")
            summary_logger.info(f"[SAVE] Matched count: {result.matched_count}")
        else:
            summary_logger.warning(
                f"[SAVE] ⚠️  WARNING: Update operation completed but no documents were modified"
            )
            summary_logger.warning(f"[SAVE] Matched count: {result.matched_count}")

        summary_logger.info(f"[SAVE] Summary save operation completed")
        summary_logger.info("-" * 80)

    except Exception as e:
        summary_logger.error(f"[SAVE] ❌ ERROR saving conversation summary: {e}")
        summary_logger.error(f"[SAVE] Error details: {str(e)}", exc_info=True)
        print(f"Error saving conversation summary: {e}")


def save_message_to_conversation(
    user_id: str,
    conversation_id: str,
    role: str,
    content: str,
    references: Optional[str] = None,
    sources: Optional[List[Dict[str, Any]]] = None,
    source_id: Optional[str] = None,
    doc_id: Optional[str] = None,
    retrieved_context: Optional[str] = None,
    file_context: Optional[str] = None,
    web_search_enabled: Optional[bool] = None,
):
    """Save a message to the conversation in MongoDB."""
    try:

        def _normalize_retrieved_id(raw_id: Any) -> Optional[str]:
            if raw_id is None:
                return None
            normalized = str(raw_id).strip()
            if not normalized:
                return None
            if "_chunk_" in normalized:
                normalized = normalized.split("_chunk_")[0]
            return normalized or None

        message = {
            "role": role,
            "content": content,
            "references": references,
            "timestamp": datetime.now(timezone.utc),
            "sources": sources,
        }

        # Add retrieved_context if provided
        if retrieved_context is not None:
            message["retrieved_context"] = retrieved_context

        # Add file_context if provided
        if file_context is not None:
            message["file_context"] = file_context

        # Build the $set operation for conversation-level fields
        set_fields = {"user_id": user_id, "last_updated": datetime.now(timezone.utc)}

        # Only add source_id and doc_id to conversation level if they are provided
        if source_id is not None:
            set_fields["source_id"] = source_id
        if doc_id is not None:
            set_fields["doc_id"] = doc_id
        if web_search_enabled is not None:
            set_fields["web_search_enabled"] = web_search_enabled

        update_operation: Dict[str, Any] = {
            "$push": {"messages": message},
            "$set": set_fields,
        }

        # Persist fetched IDs at the conversation level for future exclusion on "show me more".
        # We use source.id and metadata.id as candidates, then normalize chunk IDs.
        if role == "assistant" and sources:
            fetched_ids: List[str] = []
            seen_ids = set()
            for source in sources:
                source_id_candidate = _normalize_retrieved_id(source.get("id"))
                metadata_id_candidate = _normalize_retrieved_id(
                    (source.get("metadata") or {}).get("id")
                )

                for candidate in [source_id_candidate, metadata_id_candidate]:
                    if candidate and candidate not in seen_ids:
                        seen_ids.add(candidate)
                        fetched_ids.append(candidate)

            if fetched_ids:
                update_operation["$addToSet"] = {"fetched_ids": {"$each": fetched_ids}}

        conversations_collection.update_one(
            {"conversation_id": conversation_id, "user_id": user_id},
            update_operation,
            upsert=True,
        )
    except Exception as e:
        print(f"Error saving message to conversation: {e}")


def format_conversation_history(messages: List[ConversationMessage]) -> str:
    """Format conversation history for the LLM."""
    if not messages:
        return "No previous conversation."

    formatted = []
    for msg in messages:
        formatted.append(f"{msg.role.title()}: {msg.content}")

    return "\n".join(formatted)


def get_last_retrieved_context(messages: List[ConversationMessage]) -> Optional[str]:
    """Get the last retrieved context from conversation history."""
    if not messages:
        return None

    # Look for the most recent assistant message with retrieved_context
    for msg in reversed(messages):
        if (
            msg.role == "assistant"
            and hasattr(msg, "retrieved_context")
            and msg.retrieved_context
        ):
            return msg.retrieved_context

    return None


def get_last_file_context(messages: List[ConversationMessage]) -> Optional[str]:
    """Get the last file context from conversation history."""
    if not messages:
        return None

    # Look for the most recent message (user or assistant) with file_context
    for msg in reversed(messages):
        if hasattr(msg, "file_context") and msg.file_context:
            return msg.file_context

    return None


def get_conversation_fetched_ids(user_id: str, conversation_id: str) -> List[str]:
    """
    Retrieve deduplicated fetched IDs saved for a conversation.
    These IDs are used to exclude previously shown documents from future Pinecone retrievals.
    """
    try:
        conversation = conversations_collection.find_one(
            {"conversation_id": conversation_id, "user_id": user_id},
            {"fetched_ids": 1},
        )
        if not conversation:
            return []

        raw_ids = conversation.get("fetched_ids", []) or []
        normalized_ids: List[str] = []
        seen = set()
        for raw_id in raw_ids:
            candidate = str(raw_id).strip()
            if not candidate:
                continue
            if "_chunk_" in candidate:
                candidate = candidate.split("_chunk_")[0]
            if candidate not in seen:
                seen.add(candidate)
                normalized_ids.append(candidate)

        return normalized_ids
    except Exception as e:
        logger.warning(f"Failed to load conversation fetched_ids: {e}")
        return []


def analyze_query_for_search_need(
    user_query: str, conversation_history: str, analysis_lm: Optional[dspy.LM] = None
) -> bool:
    """
    Analyze user query to determine if a new search is needed. Also consider the conversation history to determine if the user is asking a follow up question or a new question.
    Returns True if search is needed, False if existing context can be reused.
    """
    try:
        normalized_query = (user_query or "").strip().lower()

        # Deterministic override: expansion requests should trigger fresh retrieval.
        # This prevents loops where "find me more" keeps reusing old context.
        expansion_patterns = [
            r"^\s*more\s*$",
            r"^\s*find me more\s*$",
            r"^\s*any more\s*$",
            r"^\s*show me more\s*$",
            r"\b(more|additional|other|another|different|new)\b.*\b(article|articles|source|sources|result|results|example|examples)\b",
            r"\b(find|show|give|list)\b.*\b(more|additional|other|another|different|new)\b",
            r"\b(not already mentioned|haven't mentioned|you didn't mention)\b",
        ]
        if any(re.search(pattern, normalized_query) for pattern in expansion_patterns):
            logger.info(
                "🔍 Query analysis override: expansion intent detected; forcing new search for query '%s'",
                user_query,
            )
            return True

        # Keep lightweight conversational responses from triggering unnecessary retrieval.
        small_talk_patterns = [
            r"^\s*(thanks|thank you|ok|okay|got it|great|awesome|cool)\s*[!.]*\s*$",
            r"^\s*(hi|hello|hey)\s*[!.]*\s*$",
        ]
        if any(re.search(pattern, normalized_query) for pattern in small_talk_patterns):
            logger.info(
                "🔍 Query analysis override: conversational intent detected; reusing context for query '%s'",
                user_query,
            )
            return False

        # Create DSPy predictor for query analysis
        query_analyzer = dspy.Predict(QueryAnalysis)

        # DEBUGGING
        logger.info(
            f"Analyzing query for search need. User query: '{user_query}'; Conversation history: '{conversation_history}'"
        )

        # Use the DSPy predictor to analyze the query
        with dspy.context(lm=analysis_lm or llm):
            result = query_analyzer(
                user_query=user_query, conversation_history=conversation_history
            )

        # Extract the needs_search boolean from the result
        needs_search_raw = result.needs_search
        explanation = getattr(result, "explanation", "No explanation provided")
        logger.debug(
            f"🔍 Raw needs_search value: {needs_search_raw} (type: {type(needs_search_raw)})"
        )

        # Convert to boolean if it's a string
        if isinstance(needs_search_raw, str):
            needs_search = needs_search_raw.lower().strip() in [
                "true",
                "1",
                "yes",
                "needs search",
                "search needed",
            ]
        else:
            needs_search = bool(needs_search_raw)

        logger.info(
            f"🔍 Query analysis: '{user_query[:50]}...' -> needs_search: {needs_search}"
        )
        logger.info(f"💡 Reasoning: {explanation}")
        return needs_search

    except Exception as e:
        logger.error(f"❌ Error analyzing query: {e}")
        # Default to True (perform search) if analysis fails
        return True


def get_collection_for_source(source_id: str):
    """Get collection and collection name based on source_id from sources collection."""
    try:
        obj_id = ObjectId(source_id)

        # Query the sources collection to get the collection_name
        source = db.sources.find_one({"_id": obj_id})
        if not source:
            return None, None

        collection_name = source.get("collection_name")
        if not collection_name:
            return None, None

        # Get the actual collection using the collection_name
        collection = db[collection_name]

        return collection, collection_name

    except Exception:
        return None, None


def get_pinecone_index_for_source(source_id: str) -> str:
    """Get pinecone_index from source_id in sources collection."""
    try:
        obj_id = ObjectId(source_id)

        # Query the sources collection to get the pinecone_index
        source = db.sources.find_one({"_id": obj_id})
        if not source:
            return None

        pinecone_index = source.get("pinecone_index")
        return pinecone_index

    except Exception:
        return None


def generate_agent_ids_hash(agent_ids: List[str]) -> str:
    """Generate a hash from a list of agent IDs to use as cache key."""
    # Sort the IDs to ensure consistent hashing regardless of order
    sorted_ids = sorted(agent_ids)
    ids_string = ",".join(sorted_ids)
    return hashlib.md5(ids_string.encode()).hexdigest()


# ============================================
# MongoDB-backed Document Chat Session Management
# ============================================


def get_or_create_document_chat(document_id: str, project_id: str) -> Dict:
    """Get or create a document chat session in MongoDB, keyed by document_id."""
    chat = document_chats_collection.find_one({"document_id": document_id})
    if chat:
        return chat
    # Create new chat session
    chat_doc = {
        "document_id": document_id,
        "project_id": project_id,
        "conversation": [],
        "summary_generated": False,
        "summary": None,
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    }
    document_chats_collection.insert_one(chat_doc)
    return chat_doc


def add_message_to_document_chat(document_id: str, role: str, content: str):
    """Append a message to the document chat conversation in MongoDB."""
    document_chats_collection.update_one(
        {"document_id": document_id},
        {
            "$push": {
                "conversation": {
                    "role": role,
                    "content": content,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            },
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
    )


def set_document_chat_summary(document_id: str, summary: str):
    """Mark the summary as generated and store it for a document chat."""
    document_chats_collection.update_one(
        {"document_id": document_id},
        {
            "$set": {
                "summary_generated": True,
                "summary": summary,
                "updated_at": datetime.now(timezone.utc),
            }
        },
    )


def reset_document_chat(document_id: str):
    """Reset a document chat session (clear conversation and summary)."""
    document_chats_collection.update_one(
        {"document_id": document_id},
        {
            "$set": {
                "conversation": [],
                "summary_generated": False,
                "summary": None,
                "updated_at": datetime.now(timezone.utc),
            }
        },
    )


def detect_cross_state_ambiguity(query: str, retrieved_context: str) -> Optional[str]:
    """
    Detect if the query might be referring to laws from multiple states.
    Returns a clarification prompt if ambiguity is detected, None otherwise.
    """
    import re

    # List of US state names and abbreviations (excluding Michigan)
    other_states = [
        "alabama",
        "alaska",
        "arizona",
        "arkansas",
        "california",
        "colorado",
        "connecticut",
        "delaware",
        "florida",
        "georgia",
        "hawaii",
        "idaho",
        "illinois",
        "indiana",
        "iowa",
        "kansas",
        "kentucky",
        "louisiana",
        "maine",
        "maryland",
        "massachusetts",
        "minnesota",
        "mississippi",
        "missouri",
        "montana",
        "nebraska",
        "nevada",
        "new hampshire",
        "new jersey",
        "new mexico",
        "new york",
        "north carolina",
        "north dakota",
        "ohio",
        "oklahoma",
        "oregon",
        "pennsylvania",
        "rhode island",
        "south carolina",
        "south dakota",
        "tennessee",
        "texas",
        "utah",
        "vermont",
        "virginia",
        "washington",
        "west virginia",
        "wisconsin",
        "wyoming",
        # Common abbreviations
        "al",
        "ak",
        "az",
        "ar",
        "ca",
        "co",
        "ct",
        "de",
        "fl",
        "ga",
        "hi",
        "id",
        "il",
        "in",
        "ia",
        "ks",
        "ky",
        "la",
        "me",
        "md",
        "ma",
        "mn",
        "ms",
        "mo",
        "mt",
        "ne",
        "nv",
        "nh",
        "nj",
        "nm",
        "ny",
        "nc",
        "nd",
        "oh",
        "ok",
        "or",
        "pa",
        "ri",
        "sc",
        "sd",
        "tn",
        "tx",
        "ut",
        "vt",
        "va",
        "wa",
        "wv",
        "wi",
        "wy",
    ]

    query_lower = query.lower()
    context_lower = retrieved_context.lower() if retrieved_context else ""

    # Check if query mentions another state
    mentioned_states = []
    for state in other_states:
        # Use word boundaries to avoid false positives
        pattern = r"\b" + re.escape(state) + r"\b"
        if re.search(pattern, query_lower):
            mentioned_states.append(state.title())

    # Check for statute patterns that might indicate cross-state references
    # Pattern like "Section 123" or "Article 5" without Michigan context
    statute_pattern = r"\b(section|article|statute|code)\s+\d+"
    has_statute_reference = bool(re.search(statute_pattern, query_lower))

    # Michigan keywords with word boundaries to avoid false positives (e.g., 'mi' in 'mississippi')
    michigan_keywords = [
        r"\bmichigan\b",
        r"\bmi\b",
        r"\bmcl\b",
        r"\bmac\b",
        r"\bdetroit\b",
        r"\blansing\b",
        r"\bgrand rapids\b",
    ]
    has_michigan_context = any(re.search(kw, query_lower) for kw in michigan_keywords)

    # If another state is mentioned and no Michigan context
    if mentioned_states and not has_michigan_context:
        states_str = ", ".join(mentioned_states[:3])  # Limit to first 3

        # Issue 4 specific: Clarify PA vs Public Act
        extra_note = ""
        if "Pa" in mentioned_states:
            extra_note = " (Note: In Michigan, 'PA' often refers to a 'Public Act')."

        return f"\n\n**CLARIFICATION NEEDED:** Your query mentions {states_str}{extra_note}. This system specializes in Michigan laws. Are you asking about Michigan law specifically, or would you like information about {states_str}? Please clarify so I can provide the most accurate response.\n"

    # If generic statute reference without Michigan context
    if has_statute_reference and not has_michigan_context and not mentioned_states:
        return "\n\n**NOTE:** This system specializes in Michigan Compiled Laws (MCL) and Michigan Administrative Code (MAC). The response below assumes you are asking about Michigan law. If you meant a different state, please specify.\n"

    return None


def perform_web_search(
    original_query: str, contextual_query: Optional[str] = None
) -> Optional[str]:
    """
    Perform web search using OpenAI's Responses API with web_search_preview tool.
    Returns the search results as a formatted string, or None if search fails or no results.
    """
    try:
        from openai import OpenAI

        openai_api_key = os.getenv("OPENAI_API_KEY")
        if not openai_api_key:
            logger.warning("⚠️ OpenAI API key not configured; skipping web search")
            return None

        client = OpenAI(api_key=openai_api_key)

        # Use a model that supports web_search_preview (gpt-4o or gpt-4o-mini)
        model = os.getenv("WEB_SEARCH_MODEL", "gpt-5.4-nano")
        
        _instructions = (
            "You are a research assistant. Use the web_search tool to retrieve "
            "reliable, relevant sources.\n\n"
            "You will be given:\n"
            "- Original user query: what the user typed this turn.\n"
            "- Contextualized search query (if present): a concise rewrite that "
            "includes necessary missing context from prior conversation.\n\n"
            "Search behavior:\n"
            "- Prefer the contextualized search query for keywords and disambiguation.\n"
            "- Answer the intent of the original user query.\n"
            "- Include reference links to the sources you find.\n"
            # "- Prefer official .gov HTML pages when possible.\n"
            "- If the contextualized query conflicts with the original, defer to the original.\n"
        )

        _input = f"Original user query:\n{original_query}\n"
        if contextual_query and contextual_query.strip():
            _input += f"\nContextualized search query:\n{contextual_query.strip()}\n"
        print("********************")
        print(f"**WEB SEARCHING: {_input}")
        print("********************")
        response = client.responses.create(
            instructions=_instructions,
            model=model, 
            tools=[{"type": "web_search_preview"}],
            reasoning={"effort": "medium"},
            input=_input,
        )

        # Extract the output text and citations
        output_text = getattr(response, "output_text", None)
        citations = getattr(response, "citations", None)

        if not output_text:
            logger.info("ℹ️ Web search completed but no results found")
            return None

        # TODO: Remove the following code, for now I am just commenting it out.
        # # Filter out downloadable file URLs (PDFs, spreadsheets, etc.) which tend to go stale
        # import re as _re

        # _download_pattern = _re.compile(
        #     r"https?://[^\s\)\"\']+\.(?:pdf|xlsx?|csv|zip|docx?)(?:[^\s\)\"\']*)",
        #     _re.IGNORECASE,
        # )

        # filtered_output = _download_pattern.sub(
        #     "[link removed — downloadable file]", output_text
        # )
        filtered_output = output_text

        # Format the web search results with enhanced disclaimer
        web_search_context = "\n\n**WEB SEARCH RESULTS:**\n"
        web_search_context += (
            "**LATEST LIVE WEB DATA (May be more current than internal records)**\n"
        )
        web_search_context += "*Note: This information is retrieved from the live web. Prefer official .gov HTML pages when citing. Do NOT cite any removed links.*\n\n"
        web_search_context += filtered_output

        # Add citations if available (excluding downloadable file URLs)
        if citations:
            web_search_context += "\n\n**WEB SEARCH CITATIONS:**\n"
            cite_num = 0
            for citation in citations:
                url = getattr(citation, "url", "N/A")
                title = getattr(citation, "title", "N/A")
                # if url and _download_pattern.match(url):
                #     logger.info(
                #         f"🗑️ Filtered out downloadable URL from citations: {url[:80]}"
                #     )
                #     continue
                cite_num += 1
                web_search_context += f"{cite_num}. {title}\n   URL: {url}\n"

        logger.info(
            f"✅ Web search completed - found {len(output_text)} characters of results"
        )
        if citations:
            logger.info(f"✅ Web search found {len(citations)} citations")

        return web_search_context

    except Exception as e:
        logger.error(f"❌ Error performing web search: {e}")
        import traceback

        traceback.print_exc()
        # Don't fail the entire request if web search fails
        return None


@app.get("/")
async def root():
    return {"message": "Mackinac Research API is running"}


@app.post("/test-file-summary")
async def test_file_summary(file: UploadFile = File(...)):
    """
    Test endpoint that uploads a document or image to OpenAI and returns a summary.

    Supports PNG, JPEG/JPG, PDF, and DOCX files. The file is uploaded to the OpenAI
    Files API (purpose=user_data) and then summarized with the Responses API using
    the uploaded file as context.
    """
    if file is None or not file.filename:
        raise HTTPException(status_code=400, detail="A file upload is required.")

    openai_api_key = os.getenv("OPENAI_API_KEY")
    if not openai_api_key:
        raise HTTPException(
            status_code=500, detail="OpenAI API key is not configured on the server."
        )

    file_extension = os.path.splitext(file.filename)[1].lower()
    if file_extension not in ALLOWED_FILE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=("Unsupported file type. Allowed types: png, jpg, jpeg, pdf, docx."),
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    from openai import OpenAI

    client = OpenAI(api_key=openai_api_key)
    model = os.getenv("FILE_SUMMARY_MODEL", "gpt-4o-mini")

    try:
        summary_result = summarize_file_bytes_with_openai(
            client=client,
            file_name=file.filename,
            file_extension=file_extension,
            file_bytes=file_bytes,
            model=model,
        )
        return summary_result
    except Exception as exc:
        logger.exception("Error while summarizing uploaded file: %s", exc)
        raise HTTPException(
            status_code=502,
            detail=f"Failed to summarize the uploaded file: {exc}",
        ) from exc


# endpoint for testing the web search
@app.post("/test-web-search")
async def test_web_search(query: str = Form(...)):
    """
    Test endpoint that performs a web search using the OpenAI Responses API with web_search_preview tool.
    """

    return {
        "query": query,
        "web_search_results": perform_web_search(original_query=query)
    }

@app.post("/chat", response_model=ChatResponse)
async def chat(
    user_id: str = Form(...),
    query: str = Form(...),
    conversation_id: Optional[str] = Form(None),
    source_id: Optional[str] = Form(None),
    files: List[UploadFile] = File(default=[]),
):
    """
    Chat endpoint that processes user queries with context retrieval and conversation history.
    Supports file uploads (png, jpg, jpeg, pdf, docx).
    """
    import time

    start_time = time.time()
    try:
        # Handle file uploads if any
        saved_file_paths = []
        file_context = ""
        if files:
            saved_file_paths = save_uploaded_files(user_id, files)
            print(f"Saved {len(saved_file_paths)} files for user {user_id}")

            # Process files with OpenAI to get context
            file_context = process_uploaded_files(saved_file_paths)
            print(f"Generated file context: {len(file_context)} characters")

        # Create request object for compatibility
        request = ChatRequest(
            user_id=user_id,
            query=query,
            conversation_id=conversation_id,
            source_id=source_id,
            files=saved_file_paths,
        )
        # Generate conversation_id if not provided
        conversation_id = request.conversation_id or str(uuid.uuid4())

        # Retrieve conversation history with smart summarization
        history_text, should_summarize = get_conversation_history_with_summaries(
            request.user_id, conversation_id, limit=10, summarize_threshold=10
        )

        # If no files were uploaded, try to retrieve file context from conversation history
        if not file_context:
            conversation = conversations_collection.find_one(
                {"conversation_id": conversation_id, "user_id": request.user_id}
            )
            if conversation:
                messages = conversation.get("messages", [])
                if messages:
                    for msg in reversed(messages):
                        if msg.get("file_context"):
                            file_context = msg.get("file_context")
                            print(
                                f"Retrieved file context from conversation history - {len(file_context)} characters"
                            )
                            break

        # Get the appropriate vector store based on source_id
        vector_store = None
        if request.source_id:
            pinecone_index = get_pinecone_index_for_source(request.source_id)
            if pinecone_index:
                vector_store = VectorStore(
                    index_name=pinecone_index,
                    pinecone_client=pinecone_client,
                )
            else:
                raise HTTPException(
                    status_code=404, detail="Source not found or missing pinecone_index"
                )
        else:
            # Fallback to default index if no source_id provided
            vector_store = VectorStore(
                index_name=os.getenv("PINECONE_INDEX"),
                pinecone_client=pinecone_client,
            )

        # Get active prompt template for instructions
        active_template = prompt_manager.get_active_prompt_template()
        if active_template:
            prompt_instructions = active_template.instructions
        else:
            prompt_instructions = """
            **INSTRUCTIONS**
            Generate a response to a user question based on the context and conversation history, including references to relevant MCL sections or Michigan Administrative Code documents.
            
            **OUTPUT**
            1. A clear answer to the user's question
            2. Citations to specific MCL sections or Michigan Administrative Code references that support the answer
            3. Direct quotes or summaries from the relevant legal documents when appropriate
            
            **RULES**
            1. This system specializes in Michigan law. If a query is ambiguous or could apply to multiple states, explicitly ask for clarification.
            2. Prioritize Michigan-specific information.
            3. If the user's question is not related to the context or Michigan policy, you should say "I'm sorry, I don't know how to answer that question."
            4. If the user's question is related to the context, you should answer the question based on the context.
            """

        # Add file context to the user question if files were uploaded
        user_question_with_context = request.query
        if file_context:
            user_question_with_context = f"""
            {request.query}
            ----
            {file_context}"""

        # "Contextual Anchoring" (Issue 6): Retrieve metadata from previous turn to guide search
        previous_sources_metadata = []
        previous_fetched_ids = []
        try:
            conversation = conversations_collection.find_one(
                {"conversation_id": conversation_id, "user_id": request.user_id}
            )
            if conversation and "messages" in conversation:
                # check the last 3 messages for sources
                for msg in reversed(conversation["messages"]):
                    if msg.get("role") == "assistant" and msg.get("sources"):
                        for source in msg["sources"]:
                            meta = source.get("metadata", {})
                            previous_sources_metadata.append(meta)
                        break  # only take the very last turn's context
                previous_fetched_ids = conversation.get("fetched_ids", []) or []
        except Exception as e:
            logger.warning(f"Failed to retrieve context metadata: {e}")

        # Initialize search tools with context
        search_tools = SearchTools(vector_store=vector_store)
        if previous_sources_metadata:
            search_tools.set_context_metadata(previous_sources_metadata)
            logger.info(
                f"⚓️ Anchoring search to previous topic context ({len(previous_sources_metadata)} sources)"
            )
        if previous_fetched_ids:
            search_tools.set_excluded_ids(previous_fetched_ids)
            logger.info(
                f"🚫 Excluding {len(previous_fetched_ids)} previously fetched IDs from Pinecone search"
            )

        # Generate response using DSPy ReAct module - let the agent decide when to search
        chat_generator = ChatResponseGenerator(
            vector_store=vector_store, search_tools=search_tools
        )
        with dspy.context(lm=llm):
            response = chat_generator(
                prompt_instructions=prompt_instructions,
                conversation_history=history_text,
                user_question=user_question_with_context,
            )

        # Get sources from any searches the agent performed
        sources_for_storage = chat_generator.get_sources()

        # Save user message to conversation with file context
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="user",
            content=request.query,
            source_id=request.source_id,
            file_context=file_context if file_context else None,
        )

        # Save assistant response to conversation with actual sources if any were used
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="assistant",
            content=response.answer,
            sources=sources_for_storage,
            source_id=request.source_id,
        )

        # Trigger summarization if needed (non-blocking, runs after response)
        if should_summarize:
            summary_logger.info("=" * 80)
            summary_logger.info("[TRIGGER] Summarization trigger detected!")
            summary_logger.info(f"[TRIGGER] Conversation ID: {conversation_id}")
            summary_logger.info(f"[TRIGGER] User ID: {request.user_id}")
            try:
                conversation = conversations_collection.find_one(
                    {"conversation_id": conversation_id, "user_id": request.user_id}
                )
                if conversation:
                    messages = conversation.get("messages", [])
                    summaries = conversation.get("summaries", [])

                    summary_logger.info(
                        f"[TRIGGER] Found conversation with {len(messages)} total messages"
                    )
                    summary_logger.info(
                        f"[TRIGGER] Existing summaries: {len(summaries)}"
                    )

                    last_summarized = 0
                    if summaries:
                        last_summarized = max(
                            s.get("message_end_index", 0) for s in summaries
                        )
                        summary_logger.info(
                            f"[TRIGGER] Last summarized index: {last_summarized}"
                        )

                    unsummarized_count = len(messages) - last_summarized
                    summary_logger.info(
                        f"[TRIGGER] Unsummarized messages: {unsummarized_count}"
                    )

                    chunk_size = 10
                    if unsummarized_count >= chunk_size:
                        chunk_end = last_summarized + chunk_size
                        summary_logger.info(
                            f"[TRIGGER] ✅ Conditions met - proceeding with summarization"
                        )
                        summary_logger.info(
                            f"[TRIGGER] Will summarize messages {last_summarized} to {chunk_end}"
                        )

                        summary = summarize_conversation_chunk(
                            messages, last_summarized, chunk_end
                        )
                        if summary:
                            summary_logger.info(
                                f"[TRIGGER] Summary generated, now saving to database..."
                            )
                            save_conversation_summary(
                                request.user_id,
                                conversation_id,
                                summary,
                                last_summarized,
                                chunk_end,
                            )
                            summary_logger.info(
                                f"[TRIGGER] ✅ COMPLETE: Summarized conversation messages {last_summarized}-{chunk_end}"
                            )
                            print(
                                f"Summarized conversation messages {last_summarized}-{chunk_end}"
                            )
                        else:
                            summary_logger.error(
                                f"[TRIGGER] ❌ FAILED: Summary generation returned empty string"
                            )
                    else:
                        summary_logger.info(
                            f"[TRIGGER] ⚠️  Skipping: Only {unsummarized_count} unsummarized messages (need {chunk_size})"
                        )
                else:
                    summary_logger.warning(
                        f"[TRIGGER] ⚠️  Conversation not found in database"
                    )
            except Exception as e:
                summary_logger.error(
                    f"[TRIGGER] ❌ ERROR during background summarization: {e}"
                )
                summary_logger.error(
                    f"[TRIGGER] Error details: {str(e)}", exc_info=True
                )
                print(f"Error during background summarization: {e}")
        else:
            # Log when summarization is NOT triggered
            summary_logger.debug(
                f"[TRIGGER] Summarization not needed for conversation {conversation_id}"
            )

        end_time = time.time()
        total_time = end_time - start_time
        print(f"Chat endpoint completed in {total_time:.2f} seconds")

        return ChatResponse(
            conversation_id=conversation_id,
            response=f"{response.answer}\n\nReferences: {response.references}",
            sources=sources_for_storage,
            timestamp=datetime.now(timezone.utc),
        )

    except Exception as e:
        end_time = time.time()
        total_time = end_time - start_time
        print(f"Chat endpoint failed after {total_time:.2f} seconds: {str(e)}")
        raise HTTPException(
            status_code=500, detail=f"Error processing chat request: {str(e)}"
        )


@app.post("/simple_chat", response_model=ChatResponse)
async def simple_chat(
    user_id: str = Form(...),
    query: str = Form(...),
    conversation_id: Optional[str] = Form(None),
    source_id: Optional[str] = Form(None),
    files: List[UploadFile] = File(default=[]),
):
    """
    Simple chat endpoint that uses dspy.Predict instead of ReAct.
    Processes files, retrieves conversation history, searches for relevant docs, and generates response.
    Supports file uploads (png, jpg, jpeg, pdf, docx).
    """
    import time

    start_time = time.time()
    logger.info(
        f"🚀 Starting simple_chat endpoint for user {user_id}, query length: {len(query)}"
    )

    try:
        # Step 1: Process files and create context if files provided
        step_start = time.time()
        saved_file_paths = []
        file_context = ""
        if files:
            logger.info(f"📁 Processing {len(files)} file uploads for user {user_id}")
            saved_file_paths = save_uploaded_files(user_id, files)
            file_save_time = time.time() - step_start
            logger.info(
                f"✅ File saving completed in {file_save_time:.3f}s - saved {len(saved_file_paths)} files"
            )

            # Process files with OpenAI to get context
            file_processing_start = time.time()
            file_context = process_uploaded_files(saved_file_paths)
            file_processing_time = time.time() - file_processing_start
            logger.info(
                f"✅ File processing completed in {file_processing_time:.3f}s - generated {len(file_context)} characters of context"
            )
        else:
            logger.info("📁 No files uploaded for this request")
        file_total_time = time.time() - step_start
        logger.info(f"⏱️ Total file processing time: {file_total_time:.3f}s")

        # Create request object for compatibility
        request_creation_start = time.time()
        request = ChatRequest(
            user_id=user_id,
            query=query,
            conversation_id=conversation_id,
            source_id=source_id,
            files=saved_file_paths,
        )
        request_creation_time = time.time() - request_creation_start
        logger.info(f"✅ Request object creation: {request_creation_time:.3f}s")

        # Step 2: Generate conversation_id if not provided
        conversation_id_start = time.time()
        conversation_id = request.conversation_id or str(uuid.uuid4())
        conversation_id_time = time.time() - conversation_id_start
        logger.info(f"✅ Conversation ID generation: {conversation_id_time:.3f}s")

        # Step 3: Find conversation history with smart summarization
        history_start = time.time()
        history_text, should_summarize = get_conversation_history_with_summaries(
            request.user_id, conversation_id, limit=10, summarize_threshold=10
        )
        history_retrieval_time = time.time() - history_start
        logger.info(
            f"✅ Conversation history retrieval with summarization: {history_retrieval_time:.3f}s - {len(history_text)} characters"
        )

        # If no files were uploaded, try to retrieve file context from conversation history
        if not file_context:
            conversation = conversations_collection.find_one(
                {"conversation_id": conversation_id, "user_id": request.user_id}
            )
            if conversation:
                messages = conversation.get("messages", [])
                if messages:
                    for msg in reversed(messages):
                        if msg.get("file_context"):
                            file_context = msg.get("file_context")
                            logger.info(
                                f"✅ Retrieved file context from conversation history - {len(file_context)} characters"
                            )
                            break
                    if not file_context:
                        logger.info("ℹ️ No file context found in conversation history")

        # Step 4: Get the appropriate vector store based on source_id
        vector_store_start = time.time()
        vector_store = None
        if request.source_id:
            logger.info(f"🔍 Using specific source_id: {request.source_id}")
            pinecone_index = get_pinecone_index_for_source(request.source_id)
            if pinecone_index:
                vector_store = VectorStore(
                    index_name=pinecone_index,
                    pinecone_client=pinecone_client,
                )
                logger.info(
                    f"✅ Vector store created for source {request.source_id} with index {pinecone_index}"
                )
            else:
                logger.error(
                    f"❌ Source not found or missing pinecone_index: {request.source_id}"
                )
                raise HTTPException(
                    status_code=404, detail="Source not found or missing pinecone_index"
                )
        else:
            logger.info("🔍 Using default vector store")
            # Fallback to default index if no source_id provided
            vector_store = VectorStore(
                index_name=os.getenv("PINECONE_INDEX"),
                pinecone_client=pinecone_client,
            )
            logger.info(
                f"✅ Default vector store created with index {os.getenv('PINECONE_INDEX')}"
            )
        vector_store_time = time.time() - vector_store_start
        logger.info(f"⏱️ Vector store setup: {vector_store_time:.3f}s")

        # Get active prompt template for instructions
        prompt_start = time.time()
        active_template = prompt_manager.get_active_prompt_template()
        if active_template:
            prompt_instructions = active_template.instructions
            logger.info(f"✅ Using active prompt template: {active_template.name}")
        else:
            prompt_instructions = """
            **INSTRUCTIONS**
            Generate a response to a user question based on the context and conversation history, including references to relevant MCL sections or Michigan Administrative Code documents.
            
            **OUTPUT**
            1. A clear answer to the user's question with legal references EMBEDDED INLINE within each paragraph
            2. Each mention of a law, regulation, or code section should immediately be followed by its reference link in the same sentence/paragraph
            3. Direct quotes or summaries from the relevant legal documents when appropriate
            
            **CRITICAL FORMATTING RULES**
            - Embed references INLINE: When you mention "Section 1 (R 792.10101)", immediately add the link: "Section 1 (R 792.10101) <a href=\"url_from_context\">R 792.10101</a> states that..."
            - Do NOT create a separate "Legal References" section at the end
            - Do NOT use emoji symbols like ⚖
            - References should appear naturally within the flow of the answer
            - Only use URLs from the provided context - never fabricate links
            - If a URL is not available in context, use parentheses: (R 792.10101)
            
            **RULES**
            1. This system specializes in Michigan law. If a query is ambiguous or could apply to multiple states, explicitly ask for clarification.
            2. Prioritize Michigan-specific information.
            3. If the user's question is not related to the context or Michigan policy, you should say "I'm sorry, I don't know how to answer that question."
            4. If the user's question is related to the context, you should answer the question based on the context.
            """
            logger.info("✅ Using default prompt instructions")
        prompt_time = time.time() - prompt_start
        logger.info(f"⏱️ Prompt template retrieval: {prompt_time:.3f}s")

        # Step 5: Call the search tool directly to find relevant docs
        search_start = time.time()
        logger.info(
            f"🔍 Starting document search for query: '{request.query[:100]}{'...' if len(request.query) > 100 else ''}'"
        )
        search_tools = SearchTools(vector_store=vector_store)
        previous_fetched_ids = get_conversation_fetched_ids(
            user_id=request.user_id, conversation_id=conversation_id
        )
        if previous_fetched_ids:
            search_tools.set_excluded_ids(previous_fetched_ids)
            logger.info(
                f"🚫 Excluding {len(previous_fetched_ids)} previously fetched IDs from Pinecone search"
            )
        retrieved_context = search_tools.search_similar_tool(request.query)
        search_time = time.time() - search_start
        logger.info(
            f"✅ Document search completed in {search_time:.3f}s - retrieved {len(retrieved_context)} characters of context"
        )

        # Get sources from search
        sources_start = time.time()
        sources_for_storage = search_tools.get_sources_for_storage()
        sources_time = time.time() - sources_start
        logger.info(
            f"✅ Sources extraction: {sources_time:.3f}s - found {len(sources_for_storage)} sources"
        )

        # Step 6: Call dspy.Predict with all gathered information
        prediction_start = time.time()
        logger.info("🤖 Starting DSPy prediction...")
        simple_chat_predictor = dspy.Predict(SimpleChatResponse)

        with dspy.context(lm=llm):
            response = simple_chat_predictor(
                prompt_instructions=prompt_instructions,
                conversation_history=history_text,
                retrieved_context=(
                    retrieved_context
                    if retrieved_context
                    else "No relevant context found."
                ),
                file_context=(
                    file_context if file_context else "No file context provided."
                ),
                user_question=request.query,
            )
        prediction_time = time.time() - prediction_start
        logger.info(
            f"✅ DSPy prediction completed in {prediction_time:.3f}s - generated {len(response.answer)} characters"
        )

        # Save user message to conversation with file context
        save_user_start = time.time()
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="user",
            content=request.query,
            source_id=request.source_id,
            file_context=file_context if file_context else None,
        )
        save_user_time = time.time() - save_user_start
        logger.info(f"✅ User message saved with file context: {save_user_time:.3f}s")

        # Save assistant response to conversation with sources
        save_assistant_start = time.time()
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="assistant",
            content=response.answer,
            sources=sources_for_storage,
            source_id=request.source_id,
        )
        save_assistant_time = time.time() - save_assistant_start
        logger.info(f"✅ Assistant response saved: {save_assistant_time:.3f}s")

        # Trigger summarization if needed (non-blocking, runs after response)
        if should_summarize:
            summary_logger.info("=" * 80)
            summary_logger.info(
                "[TRIGGER] Summarization trigger detected in simple_chat!"
            )
            summary_logger.info(f"[TRIGGER] Conversation ID: {conversation_id}")
            summary_logger.info(f"[TRIGGER] User ID: {request.user_id}")
            try:
                conversation = conversations_collection.find_one(
                    {"conversation_id": conversation_id, "user_id": request.user_id}
                )
                if conversation:
                    messages = conversation.get("messages", [])
                    summaries = conversation.get("summaries", [])

                    summary_logger.info(
                        f"[TRIGGER] Found conversation with {len(messages)} total messages"
                    )
                    summary_logger.info(
                        f"[TRIGGER] Existing summaries: {len(summaries)}"
                    )

                    last_summarized = 0
                    if summaries:
                        last_summarized = max(
                            s.get("message_end_index", 0) for s in summaries
                        )
                        summary_logger.info(
                            f"[TRIGGER] Last summarized index: {last_summarized}"
                        )

                    unsummarized_count = len(messages) - last_summarized
                    summary_logger.info(
                        f"[TRIGGER] Unsummarized messages: {unsummarized_count}"
                    )

                    chunk_size = 10
                    if unsummarized_count >= chunk_size:
                        chunk_end = last_summarized + chunk_size
                        summary_logger.info(
                            f"[TRIGGER] ✅ Conditions met - proceeding with summarization"
                        )
                        summary_logger.info(
                            f"[TRIGGER] Will summarize messages {last_summarized} to {chunk_end}"
                        )

                        summary = summarize_conversation_chunk(
                            messages, last_summarized, chunk_end
                        )
                        if summary:
                            summary_logger.info(
                                f"[TRIGGER] Summary generated, now saving to database..."
                            )
                            save_conversation_summary(
                                request.user_id,
                                conversation_id,
                                summary,
                                last_summarized,
                                chunk_end,
                            )
                            summary_logger.info(
                                f"[TRIGGER] ✅ COMPLETE: Summarized conversation messages {last_summarized}-{chunk_end}"
                            )
                            print(
                                f"Summarized conversation messages {last_summarized}-{chunk_end}"
                            )
                        else:
                            summary_logger.error(
                                f"[TRIGGER] ❌ FAILED: Summary generation returned empty string"
                            )
                    else:
                        summary_logger.info(
                            f"[TRIGGER] ⚠️  Skipping: Only {unsummarized_count} unsummarized messages (need {chunk_size})"
                        )
                else:
                    summary_logger.warning(
                        f"[TRIGGER] ⚠️  Conversation not found in database"
                    )
            except Exception as e:
                summary_logger.error(
                    f"[TRIGGER] ❌ ERROR during background summarization: {e}"
                )
                summary_logger.error(
                    f"[TRIGGER] Error details: {str(e)}", exc_info=True
                )
                print(f"Error during background summarization: {e}")

        end_time = time.time()
        total_time = end_time - start_time

        # Summary logging
        logger.info("=" * 60)
        logger.info("📊 SIMPLE CHAT PERFORMANCE SUMMARY")
        logger.info("=" * 60)
        logger.info(f"⏱️  File Processing:     {file_total_time:.3f}s")
        logger.info(f"⏱️  Request Creation:    {request_creation_time:.3f}s")
        logger.info(f"⏱️  Conversation ID:     {conversation_id_time:.3f}s")
        logger.info(f"⏱️  History Retrieval:   {history_retrieval_time:.3f}s")
        logger.info(f"⏱️  Vector Store Setup:  {vector_store_time:.3f}s")
        logger.info(f"⏱️  Prompt Template:     {prompt_time:.3f}s")
        logger.info(f"⏱️  Document Search:     {search_time:.3f}s")
        logger.info(f"⏱️  Sources Extraction:  {sources_time:.3f}s")
        logger.info(f"⏱️  DSPy Prediction:     {prediction_time:.3f}s")
        logger.info(f"⏱️  Save User Message:   {save_user_time:.3f}s")
        logger.info(f"⏱️  Save Assistant Msg:  {save_assistant_time:.3f}s")
        logger.info("-" * 60)
        logger.info(f"🎯 TOTAL TIME:          {total_time:.3f}s")
        logger.info(f"📝 Response Length:     {len(response.answer)} characters")
        logger.info(f"📚 Sources Found:       {len(sources_for_storage)}")
        logger.info(f"💬 Conversation ID:     {conversation_id}")
        logger.info("=" * 60)

        # References are now embedded inline in the answer, so just return the answer
        return ChatResponse(
            conversation_id=conversation_id,
            response=response.answer,  # References are embedded inline
            sources=[],
            timestamp=datetime.now(timezone.utc),
        )

    except Exception as e:
        end_time = time.time()
        total_time = end_time - start_time
        logger.error(
            f"❌ Simple chat endpoint failed after {total_time:.2f} seconds: {str(e)}"
        )
        logger.error(f"🔍 Error details: {type(e).__name__}: {str(e)}")
        raise HTTPException(
            status_code=500, detail=f"Error processing simple chat request: {str(e)}"
        )


@app.post("/simple_chat_stream")
async def simple_chat_stream(
    user_id: str = Form(...),
    query: str = Form(...),
    conversation_id: Optional[str] = Form(None),
    source_id: Optional[str] = Form(None),
    doc_id: Optional[str] = Form(None),
    web_search: bool = Form(False),  # Enable/disable web search
    llm_model_config: Optional[str] = Form(
        None
    ),  # Deprecated: ignored; template model is authoritative
    llm_model: Optional[str] = Form(
        None
    ),  # Deprecated: ignored; template model is authoritative
    files: List[UploadFile] = File(default=[]),
):
    """
    Streaming simple chat endpoint using DSPy streaming.
    Processes files, retrieves conversation history, searches for relevant docs, and generates streaming response.
    Supports file uploads (png, jpg, jpeg, pdf, docx).

    Args:
        web_search: If True, performs web search and appends results to context. Default is False.

    If doc_id is provided and valid, retrieves the specific document and uses it as context instead of RAG search.

    Test the endpoint on /simple-chat-stream-demo
    """
    import json
    import time

    start_time = time.time()
    logger.info(
        f"🚀 Starting simple_chat_stream endpoint for user {user_id}, query length: {len(query)}"
    )

    # If source_id not provided, set to default MongoDB ObjectId for MCL
    if not source_id:
        # source id for the collection containing both MCL and Admin Code documents
        source_id = "68c1939a77ac17aa078792a3"

    try:
        active_template = prompt_manager.get_active_prompt_template()
        template_model = (
            active_template.model if active_template and active_template.model else None
        )
        selected_model = normalize_chat_model_name(
            template_model or get_default_openai_model()
        )
        request_llm = build_dspy_lm_for_model(selected_model)
        logger.info(f"🧠 Using chat model: {selected_model}")

        # Generate conversation_id early so uploaded files can be persisted per conversation
        conversation_id = conversation_id or str(uuid.uuid4())
        logger.info(f"💬 Using conversation_id: {conversation_id}")

        # Step 1: Process files and create context if files provided
        saved_file_paths = []
        file_context = ""
        if files:
            logger.info(f"📁 Processing {len(files)} file uploads for user {user_id}")
            saved_file_paths = save_uploaded_files(user_id, files)
            file_context = process_uploaded_files(
                saved_file_paths,
                user_id=user_id,
                conversation_id=conversation_id,
                bucket_name=CHAT_UPLOADS_BUCKET,
                signed_url_expires_in_seconds=CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS,
            )
            logger.info(
                "✅ File processing completed - generated %s characters of context",
                len(file_context),
            )

        # Create request object for compatibility
        request = ChatRequest(
            user_id=user_id,
            query=query,
            conversation_id=conversation_id,
            source_id=source_id,
            files=saved_file_paths,
        )

        # Handle doc_id parameter - retrieve specific document if provided
        document_context = ""
        if doc_id:
            logger.info(f"📄 Retrieving document by doc_id: {doc_id}")
            if not source_id:
                logger.error("❌ source_id is required when doc_id is provided")
                raise HTTPException(
                    status_code=400,
                    detail="source_id is required when doc_id is provided",
                )

            # Get the appropriate collection based on source_id
            collection, collection_name = get_collection_for_source(source_id)
            print(f"collection: {collection}")
            print(f"collection_name: {collection_name}")

            if collection is None or collection_name is None:
                logger.error(f"❌ Source not found: {source_id}")
                raise HTTPException(status_code=404, detail="Source not found")

            # Find the specific document
            try:
                from bson import ObjectId

                doc_object_id = ObjectId(doc_id)
            except Exception:
                logger.error(f"❌ Invalid document ID format: {doc_id}")
                raise HTTPException(
                    status_code=400, detail="Invalid document ID format"
                )

            document = collection.find_one(
                {"_id": doc_object_id},
                {"html_content.html_content": 0},  # Exclude large HTML content field
            )

            if not document:
                logger.error(f"❌ Document not found: {doc_id} in source {source_id}")
                raise HTTPException(status_code=404, detail="Document not found")

            # Convert document to string format for the chat
            doc_copy = dict(document)
            doc_copy.pop("_id", None)
            doc_copy.pop("source_id", None)

            # Remove summary fields from content to avoid confusion
            keys_to_remove = [
                key
                for key in doc_copy.keys()
                if key.startswith(("ai_summary", "summary_timestamp"))
            ]
            for key in keys_to_remove:
                doc_copy.pop(key, None)

            # Format document content for chat
            document_context = (
                f"Doc URL: {os.getenv('FRONTEND_URL')}/regulation/{doc_id}\n"
            )
            for key, value in doc_copy.items():
                if isinstance(value, dict):
                    # Handle nested dictionaries (like html_content)
                    for nested_key, nested_value in value.items():
                        if nested_key != "html_content":  # Skip the large HTML content
                            document_context += f"{nested_key}: {nested_value}\n"
                else:
                    document_context += f"{key}: {value}\n"

            logger.info(
                f"✅ Document retrieved and formatted - {len(document_context)} characters of context"
            )

        # Retrieve conversation history with smart summarization
        history_text, should_summarize = get_conversation_history_with_summaries(
            request.user_id, conversation_id, limit=10, summarize_threshold=10
        )
        logger.info(
            f"✅ Conversation history retrieved with summarization - {len(history_text)} characters"
        )

        # If no files were uploaded, try to retrieve file context from conversation history
        if not file_context:
            conversation = conversations_collection.find_one(
                {"conversation_id": conversation_id, "user_id": request.user_id}
            )
            if conversation:
                messages = conversation.get("messages", [])
                if messages:
                    for msg in reversed(messages):
                        if msg.get("file_context"):
                            file_context = msg.get("file_context")
                            file_context = refresh_file_context_signed_urls(
                                file_context,
                                bucket_name=CHAT_UPLOADS_BUCKET,
                                signed_url_expires_in_seconds=CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS,
                            )
                            logger.info(
                                f"✅ Retrieved file context from conversation history - {len(file_context)} characters"
                            )
                            break
                    if not file_context:
                        logger.info("ℹ️ No file context found in conversation history")

        # Get active prompt template for instructions
        active_template = prompt_manager.get_active_prompt_template()
        if active_template:
            prompt_instructions = active_template.instructions
            logger.info(f"✅ Using active prompt template: {active_template.name}")
        else:
            prompt_instructions = """
            **INSTRUCTIONS**
            Generate a response to a user question based on the context and conversation history, including references to relevant MCL sections or Michigan Administrative Code documents.
            
            **OUTPUT**
            1. A clear answer to the user's question with legal references EMBEDDED INLINE within each paragraph
            2. Each mention of a law, regulation, or code section should immediately be followed by its reference link in the same sentence/paragraph
            3. Direct quotes or summaries from the relevant legal documents when appropriate
            
            **CRITICAL FORMATTING RULES**
            - Embed references INLINE: When you mention "Section 1 (R 792.10101)", immediately add the link: "Section 1 (R 792.10101) <a href=\"url_from_context\">R 792.10101</a> states that..."
            - Do NOT create a separate "Legal References" section at the end
            - Do NOT use emoji symbols like ⚖
            - References should appear naturally within the flow of the answer
            - Only use URLs from the provided context - never fabricate links
            - If a URL is not available in context, use parentheses: (R 792.10101)
            
            **RULES**
            1. This system specializes in Michigan law. If a query is ambiguous or could apply to multiple states, explicitly ask for clarification.
            2. Prioritize Michigan-specific information.
            3. If the user's question is not related to the context or Michigan policy, you should say "I'm sorry, I don't know how to answer that question."
            4. If the user's question is related to the context, you should answer the question based on the context.
            5. ALWAYS prioritize official .gov sources over third-party sites like Legiscan or Ballotpedia when providing citations.
            
            **RELEVANCE & QUALITY**
            - Only use retrieved context that DIRECTLY answers the user's question. Ignore tangentially related documents even if they touch the same broad topic.
            - Do NOT pad the response with extra sections, historical deep-dives, or tool/database recommendations unless the user specifically requests them.
            - If retrieved context contains outdated statistics/data and more current information is available (e.g., from web search), prefer the current data. Do not include old data unless the user asks for historical context.
            - A focused, accurate answer is always better than a comprehensive one that includes irrelevant sections.
            """
            logger.info("✅ Using default prompt instructions")

        # Handle context retrieval - intelligent decision making
        retrieved_context = ""
        sources_for_storage = []

        if doc_id:
            # Use the specific document context instead of RAG search
            logger.info("📄 Using specific document context (skipping RAG search)")
            retrieved_context = document_context
            # Create a source entry for the specific document
            sources_for_storage = [
                {"doc_id": doc_id, "source_id": source_id, "type": "specific_document"}
            ]
            logger.info(
                f"✅ Using document context - {len(retrieved_context)} characters"
            )
        else:
            # Intelligent context management: analyze query to decide if search is needed
            # Get actual conversation messages for helper functions
            conversation_messages = get_conversation_history(
                request.user_id, conversation_id, limit=10
            )
            last_retrieved_context = get_last_retrieved_context(conversation_messages)
            previous_sources_metadata = []
            previous_fetched_ids = []

            # Analyze if we need to perform a new search
            needs_search = analyze_query_for_search_need(
                user_query=request.query,
                conversation_history=history_text,
                analysis_lm=request_llm,
            )

            if needs_search:
                # Perform RAG search as usual
                logger.info(
                    "🔍 Query analysis: New search needed - performing RAG search"
                )

                # Query Rewriting (Issue 13): Transform context-dependent queries into standalone search queries
                query_rewriter = dspy.Predict(QueryRewriter)
                try:
                    with dspy.context(lm=request_llm):
                        rewrite_result = query_rewriter(
                            conversation_history=history_text, user_query=request.query
                        )
                    search_query = rewrite_result.standalone_query
                    logger.info(
                        f"🔄 Rewrote query: '{request.query}' -> '{search_query}'"
                    )
                except Exception as e:
                    logger.warning(
                        f"⚠️ Query rewriting failed: {e}. Using original query."
                    )
                    search_query = request.query

                # Get the appropriate vector store based on source_id
                vector_store = None
                if request.source_id:
                    logger.info(f"🔍 Using specific source_id: {request.source_id}")
                    pinecone_index = get_pinecone_index_for_source(request.source_id)
                    if pinecone_index:
                        vector_store = VectorStore(
                            index_name=pinecone_index,
                            pinecone_client=pinecone_client,
                        )
                        logger.info(
                            f"✅ Vector store created for source {request.source_id} with index {pinecone_index}"
                        )
                    else:
                        logger.error(
                            f"❌ Source not found or missing pinecone_index: {request.source_id}"
                        )
                        raise HTTPException(
                            status_code=404,
                            detail="Source not found or missing pinecone_index",
                        )
                else:
                    logger.info("🔍 Using default vector store")
                    vector_store = VectorStore(
                        index_name=os.getenv("PINECONE_INDEX"),
                        pinecone_client=pinecone_client,
                    )
                    logger.info(
                        f"✅ Default vector store created with index {os.getenv('PINECONE_INDEX')}"
                    )

                # "Contextual Anchoring" (Issue 6): Retrieve metadata from previous turn to guide search
                try:
                    conversation = conversations_collection.find_one(
                        {"conversation_id": conversation_id, "user_id": request.user_id}
                    )
                    if conversation and "messages" in conversation:
                        # check the last 3 messages for sources
                        for msg in reversed(conversation["messages"]):
                            if msg.get("role") == "assistant" and msg.get("sources"):
                                for source in msg["sources"]:
                                    meta = source.get("metadata", {})
                                    previous_sources_metadata.append(meta)
                                break  # only take the very last turn's context
                        previous_fetched_ids = conversation.get("fetched_ids", []) or []
                except Exception as e:
                    logger.warning(f"Failed to retrieve context metadata: {e}")

                # Call the search tool directly to find relevant docs
                logger.info(
                    f"🔍 Starting document search for query: '{search_query[:100]}{'...' if len(search_query) > 100 else ''}'"
                )
                search_tools = SearchTools(vector_store=vector_store)

                if previous_sources_metadata:
                    search_tools.set_context_metadata(previous_sources_metadata)
                    logger.info(
                        f"⚓️ Anchoring streaming search to previous topic context ({len(previous_sources_metadata)} sources)"
                    )
                if previous_fetched_ids:
                    search_tools.set_excluded_ids(previous_fetched_ids)
                    logger.info(
                        f"🚫 Excluding {len(previous_fetched_ids)} previously fetched IDs from Pinecone search"
                    )

                retrieved_context = search_tools.search_similar_tool(search_query)
                logger.info(
                    f"✅ Document search completed - retrieved {len(retrieved_context)} characters of context"
                )

                # Get sources from search
                sources_for_storage = search_tools.get_sources_for_storage()
                logger.info(
                    f"✅ Sources extraction - found {len(sources_for_storage)} sources"
                )
            else:
                # Reuse existing context from conversation
                logger.info(
                    "🧠 Query analysis: Reusing existing context - no new search needed"
                )
                if last_retrieved_context:
                    retrieved_context = last_retrieved_context
                    # Create a source entry indicating context reuse
                    sources_for_storage = [
                        {
                            "type": "context_reuse",
                            "reasoning": "Query analysis determined existing context is sufficient",
                        }
                    ]
                    logger.info(
                        f"✅ Reusing existing context - {len(retrieved_context)} characters"
                    )
                else:
                    # No previous context available, fall back to search
                    logger.info(
                        "⚠️ No previous context available, falling back to RAG search"
                    )
                    # Perform minimal search as fallback
                    vector_store = None
                    if request.source_id:
                        pinecone_index = get_pinecone_index_for_source(
                            request.source_id
                        )
                        if pinecone_index:
                            vector_store = VectorStore(
                                index_name=pinecone_index,
                                pinecone_client=pinecone_client,
                            )
                    else:
                        vector_store = VectorStore(
                            index_name=os.getenv("PINECONE_INDEX"),
                            pinecone_client=pinecone_client,
                        )

                    search_tools = SearchTools(vector_store=vector_store)
                    if previous_sources_metadata:
                        search_tools.set_context_metadata(previous_sources_metadata)
                    if not previous_fetched_ids:
                        previous_fetched_ids = get_conversation_fetched_ids(
                            user_id=request.user_id, conversation_id=conversation_id
                        )
                    if previous_fetched_ids:
                        search_tools.set_excluded_ids(previous_fetched_ids)
                        logger.info(
                            f"🚫 Excluding {len(previous_fetched_ids)} previously fetched IDs from Pinecone search"
                        )
                    retrieved_context = search_tools.search_similar_tool(request.query)
                    sources_for_storage = search_tools.get_sources_for_storage()
                    logger.info(
                        f"✅ Fallback search completed - retrieved {len(retrieved_context)} characters of context"
                    )

        # Perform web search only if enabled via web_search parameter
        if web_search:
            logger.info("🌐 Web search is enabled - performing web search")
            # Use rewritten query if available (from needs_search block), otherwise rewrite now
            if "search_query" not in locals():
                query_rewriter = dspy.Predict(QueryRewriter)
                try:
                    with dspy.context(lm=request_llm):
                        rewrite_result = query_rewriter(
                            conversation_history=history_text, user_query=request.query
                        )
                    search_query = rewrite_result.standalone_query
                    logger.info(
                        f"🔄 Rewrote query for web search: '{request.query}' -> '{search_query}'"
                    )
                except Exception as e:
                    logger.warning(
                        f"⚠️ Query rewriting failed: {e}. Using original query."
                    )
                    search_query = request.query
            logger.info(
                "🌐 Web search query inputs: original='%s' contextual='%s'",
                request.query,
                search_query,
            )
            web_search_results = perform_web_search(
                original_query=request.query, contextual_query=search_query
            )
            if web_search_results:
                # Ensure retrieved_context is initialized as a string
                if not retrieved_context:
                    retrieved_context = ""
                logger.info(f"Web search results:\n{web_search_results}")
                retrieved_context = web_search_results + "\n\n" + retrieved_context
                logger.info(
                    f"✅ Web search results appended to context - total context length: {len(retrieved_context)} characters"
                )
            else:
                logger.info("ℹ️ No web search results to append")
        else:
            logger.info("ℹ️ Web search disabled for this request")

        # Check for cross-state ambiguity and add clarification if needed
        # clarification_prompt = detect_cross_state_ambiguity(request.query, retrieved_context)
        # if clarification_prompt:
        #     logger.info("⚠️ Cross-state ambiguity detected - adding clarification prompt")
        #     if not retrieved_context:
        #         retrieved_context = ""
        #     retrieved_context = clarification_prompt + retrieved_context

        # Create DSPy streaming predictor
        simple_chat_predictor = dspy.Predict(SimpleChatResponse)

        # Create stream listeners for both answer and references fields
        stream_listeners = [
            dspy.streaming.StreamListener(
                signature_field_name="answer",
                predict=simple_chat_predictor,
                predict_name="simple_chat_predictor",
            ),
            dspy.streaming.StreamListener(
                signature_field_name="references",
                predict=simple_chat_predictor,
                predict_name="simple_chat_predictor",
            ),
        ]

        # Create status message provider for better user feedback
        class SimpleChatStatusProvider(dspy.streaming.StatusMessageProvider):
            def module_start_status_message(self, instance, inputs):
                return "🚀 Starting AI analysis..."

            def module_end_status_message(self, outputs):
                return "✅ AI analysis completed successfully"

            def lm_start_status_message(self, instance, inputs):
                return "🧠 Processing your question with AI..."

            def lm_end_status_message(self, outputs):
                return "✅ AI processing completed"

        # Streamify the predictor with status messages
        stream_predictor = dspy.streamify(
            simple_chat_predictor,
            stream_listeners=stream_listeners,
            status_message_provider=SimpleChatStatusProvider(),
            async_streaming=True,
        )

        # Save user message to conversation with file context
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="user",
            content=request.query,
            source_id=request.source_id,
            file_context=file_context if file_context else None,
            web_search_enabled=web_search,
        )
        logger.info(f"✅ User message saved to conversation with file context")

        async def generate_stream():
            """Generator function for streaming response using DSPy streaming"""
            full_answer = ""
            full_references = ""
            step = 0

            try:
                streaming_start = time.time()
                logger.info(f"🚀 Starting DSPy streaming for query: {request.query}")

                # Generate streaming response using DSPy streaming
                with dspy.context(lm=request_llm):
                    # print(f"prompt_instructions: {prompt_instructions}")
                    # print(f"conversation_history: {history_text}")
                    # print(f"retrieved_context: {retrieved_context}")
                    print("*****************************")
                    print(f"file_context: {file_context}")
                    print(f"user_question: {request.query}")
                    print(f"conversation_history: {history_text}")
                    print("*****************************")
                    async for chunk in stream_predictor(
                        prompt_instructions=prompt_instructions,
                        conversation_history=history_text,
                        retrieved_context=(
                            retrieved_context
                            if retrieved_context
                            else "No relevant context found."
                        ),
                        file_context=(
                            file_context
                            if file_context
                            else "No file context provided."
                        ),
                        user_question=request.query,
                    ):
                        if isinstance(chunk, dspy.streaming.StreamResponse):
                            # This is a token chunk - stream it directly
                            token = chunk.chunk
                            field_name = chunk.signature_field_name

                            # Add to full response based on field
                            if field_name == "answer":
                                full_answer += token
                            elif field_name == "references":
                                full_references += token

                            # Send token as SSE with field information
                            token_data = {
                                "type": "token",
                                "content": token,
                                "field": field_name,
                                "step": step,
                                "timestamp": datetime.now(timezone.utc).isoformat(),
                            }
                            yield f"data: {json.dumps(token_data)}\n\n"
                            step += 1

                        elif isinstance(chunk, dspy.streaming.StatusMessage):
                            # This is a status message - stream it as status
                            status_data = {
                                "type": "status",
                                "message": chunk.message,
                                "timestamp": datetime.now(timezone.utc).isoformat(),
                            }
                            yield f"data: {json.dumps(status_data)}\n\n"

                        elif isinstance(chunk, dspy.Prediction):
                            # This is the final prediction - send final data
                            final_data = {
                                "type": "final",
                                "answer": chunk.answer,
                                "references": chunk.references,
                                "timestamp": datetime.now(timezone.utc).isoformat(),
                            }
                            yield f"data: {json.dumps(final_data)}\n\n"

                # Send completion metadata
                end_time = time.time()
                total_time = end_time - start_time
                completion_data = {
                    "type": "completion",
                    "total_time": total_time,
                    "answer_length": len(full_answer),
                    "references_length": len(full_references),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                yield f"data: {json.dumps(completion_data)}\n\n"

                # Save assistant response to conversation
                # Since references are now embedded inline in the answer, we primarily use full_answer
                # If there are any additional references in full_references, append them (though they should be minimal)
                final_content = full_answer
                if (
                    full_references.strip()
                    and full_references.strip() not in full_answer
                ):
                    # Only append if references aren't already in the answer (backward compatibility)
                    final_content = full_answer

                if final_content.strip():
                    save_message_to_conversation(
                        user_id=request.user_id,
                        conversation_id=conversation_id,
                        role="assistant",
                        content=final_content,  # This should contain inline references
                        references=None,  # References are now embedded inline, so set to None
                        sources=sources_for_storage,
                        source_id=request.source_id,
                        retrieved_context=retrieved_context,
                        web_search_enabled=web_search,
                    )
                    logger.info(
                        f"✅ Assistant response saved to conversation with context"
                    )

                streaming_time = time.time() - streaming_start
                logger.info(
                    f"🎉 DSPy streaming completed in {streaming_time:.2f} seconds. Answer length: {len(full_answer)}, References length: {len(full_references)}"
                )

                # Trigger summarization if needed (non-blocking, runs after response)
                if should_summarize:
                    summary_logger.info("=" * 80)
                    summary_logger.info(
                        "[TRIGGER] Summarization trigger detected in simple_chat_stream!"
                    )
                    summary_logger.info(f"[TRIGGER] Conversation ID: {conversation_id}")
                    summary_logger.info(f"[TRIGGER] User ID: {request.user_id}")
                    try:
                        conversation = conversations_collection.find_one(
                            {
                                "conversation_id": conversation_id,
                                "user_id": request.user_id,
                            }
                        )
                        if conversation:
                            messages = conversation.get("messages", [])
                            summaries = conversation.get("summaries", [])

                            summary_logger.info(
                                f"[TRIGGER] Found conversation with {len(messages)} total messages"
                            )
                            summary_logger.info(
                                f"[TRIGGER] Existing summaries: {len(summaries)}"
                            )

                            last_summarized = 0
                            if summaries:
                                last_summarized = max(
                                    s.get("message_end_index", 0) for s in summaries
                                )
                                summary_logger.info(
                                    f"[TRIGGER] Last summarized index: {last_summarized}"
                                )

                            unsummarized_count = len(messages) - last_summarized
                            summary_logger.info(
                                f"[TRIGGER] Unsummarized messages: {unsummarized_count}"
                            )

                            chunk_size = 10
                            if unsummarized_count >= chunk_size:
                                chunk_end = last_summarized + chunk_size
                                summary_logger.info(
                                    f"[TRIGGER] ✅ Conditions met - proceeding with summarization"
                                )
                                summary_logger.info(
                                    f"[TRIGGER] Will summarize messages {last_summarized} to {chunk_end}"
                                )

                                summary = summarize_conversation_chunk(
                                    messages, last_summarized, chunk_end
                                )
                                if summary:
                                    summary_logger.info(
                                        f"[TRIGGER] Summary generated, now saving to database..."
                                    )
                                    save_conversation_summary(
                                        request.user_id,
                                        conversation_id,
                                        summary,
                                        last_summarized,
                                        chunk_end,
                                    )
                                    summary_logger.info(
                                        f"[TRIGGER] ✅ COMPLETE: Summarized conversation messages {last_summarized}-{chunk_end}"
                                    )
                                    print(
                                        f"Summarized conversation messages {last_summarized}-{chunk_end}"
                                    )
                                else:
                                    summary_logger.error(
                                        f"[TRIGGER] ❌ FAILED: Summary generation returned empty string"
                                    )
                            else:
                                summary_logger.info(
                                    f"[TRIGGER] ⚠️  Skipping: Only {unsummarized_count} unsummarized messages (need {chunk_size})"
                                )
                        else:
                            summary_logger.warning(
                                f"[TRIGGER] ⚠️  Conversation not found in database"
                            )
                    except Exception as e:
                        summary_logger.error(
                            f"[TRIGGER] ❌ ERROR during background summarization: {e}"
                        )
                        summary_logger.error(
                            f"[TRIGGER] Error details: {str(e)}", exc_info=True
                        )
                        print(f"Error during background summarization: {e}")

            except Exception as e:
                logger.error(f"❌ Error in DSPy streaming: {e}")
                import traceback

                traceback.print_exc()

                # Send error message in SSE format
                error_data = {
                    "type": "error",
                    "error": str(e),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                yield f"data: {json.dumps(error_data)}\n\n"

        return StreamingResponse(
            generate_stream(),
            media_type="text/plain",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "Content-Type": "text/event-stream",
            },
        )

    except HTTPException:
        raise
    except Exception as e:
        end_time = time.time()
        total_time = end_time - start_time
        import traceback

        tb = traceback.format_exc()
        error_msg = str(e) or repr(e)
        logger.error(
            f"💥 Simple chat stream endpoint failed after {total_time:.2f} seconds: {error_msg}"
        )
        logger.error(f"💥 Traceback:\n{tb}")
        raise HTTPException(
            status_code=500,
            detail=f"Error processing simple chat stream request: {error_msg}",
        )


@app.get("/conversations/{user_id}")
async def get_user_conversations(
    user_id: str,
    source_id: Optional[str] = Query(
        None, description="Filter conversations by source ID"
    ),
    doc_id: Optional[str] = Query(
        None, description="Filter conversations by document ID"
    ),
    limit: int = Query(
        100, description="Maximum number of conversations to return", ge=1, le=1000
    ),
    before_last_updated: Optional[str] = Query(
        None, description="Cursor for pagination (ISO timestamp)"
    ),
):
    """Get all conversations for a user with optional source and document filtering."""
    request_start = time.perf_counter()
    try:
        query_build_start = time.perf_counter()
        # Build filter query
        filter_query = {"user_id": user_id}

        if source_id:
            filter_query["source_id"] = source_id

        if doc_id:
            # When doc_id is provided, filter by both source_id and doc_id
            filter_query["doc_id"] = doc_id
        elif source_id:
            # When doc_id is not provided but source_id is, only get conversations
            # that have source_id but no doc_id (general source conversations)
            # filter_query["doc_id"] = {"$exists": False}
            # remove above filter to include single doc chat
            pass
        if before_last_updated:
            try:
                parsed_before_last_updated = datetime.fromisoformat(
                    before_last_updated.replace("Z", "+00:00")
                )
                if parsed_before_last_updated.tzinfo is None:
                    parsed_before_last_updated = parsed_before_last_updated.replace(
                        tzinfo=timezone.utc
                    )
                filter_query["last_updated"] = {"$lt": parsed_before_last_updated}
            except ValueError as parse_error:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid before_last_updated format: {parse_error}",
                )
        query_build_time = time.perf_counter() - query_build_start

        mongo_fetch_start = time.perf_counter()

        def fetch_conversations():
            cursor = (
                conversations_collection.find(
                    filter_query,
                    {
                        "conversation_id": 1,
                        "last_updated": 1,
                        "source_id": 1,
                        "doc_id": 1,
                        # Fetch only the first user-authored message for sidebar preview.
                        "messages": {"$elemMatch": {"role": "user"}},
                    },
                )
                .sort("last_updated", -1)
                .limit(limit + 1)
            )
            return list(cursor)

        raw_conversations = await asyncio.to_thread(fetch_conversations)
        mongo_fetch_time = time.perf_counter() - mongo_fetch_start

        has_more = len(raw_conversations) > limit
        conversations = raw_conversations[:limit]

        response_shape_start = time.perf_counter()
        result = []
        for conv in conversations:
            first_user_message = (
                conv.get("messages", [{}])[0] if conv.get("messages") else {}
            )
            conversation_data = {
                "conversation_id": conv["conversation_id"],
                "last_updated": conv.get("last_updated"),
                "last_message_preview": (
                    first_user_message.get("content", "")[:100] + "..."
                    if first_user_message.get("content", "")
                    else ""
                ),
                "source_id": conv.get("source_id"),
            }

            # Only include doc_id if it exists
            if conv.get("doc_id"):
                conversation_data["doc_id"] = conv.get("doc_id")

            result.append(conversation_data)

        next_cursor = None
        if has_more and conversations:
            last_updated = conversations[-1].get("last_updated")
            if isinstance(last_updated, datetime):
                if last_updated.tzinfo is None:
                    last_updated = last_updated.replace(tzinfo=timezone.utc)
                next_cursor = last_updated.isoformat()
            elif last_updated is not None:
                next_cursor = str(last_updated)

        response_shape_time = time.perf_counter() - response_shape_start
        total_time = time.perf_counter() - request_start
        logger.info(
            "get_user_conversations user_id=%s limit=%s returned=%s has_more=%s "
            "query_build_ms=%.2f mongo_fetch_ms=%.2f response_shape_ms=%.2f total_ms=%.2f",
            user_id,
            limit,
            len(result),
            has_more,
            query_build_time * 1000,
            mongo_fetch_time * 1000,
            response_shape_time * 1000,
            total_time * 1000,
        )

        return {
            "conversations": result,
            "pagination": {
                "limit": limit,
                "returned_count": len(result),
                "has_more": has_more,
                "next_cursor": next_cursor,
            },
        }
    except HTTPException:
        raise
    except Exception as e:
        total_time = time.perf_counter() - request_start
        logger.exception(
            "get_user_conversations failed user_id=%s after_ms=%.2f",
            user_id,
            total_time * 1000,
        )
        raise HTTPException(
            status_code=500, detail=f"Error retrieving conversations: {str(e)}"
        )


@app.get("/conversations/{user_id}/{conversation_id}")
async def get_conversation(user_id: str, conversation_id: str):
    """Get a specific conversation."""

    def convert_objectid(obj):
        """Recursively convert ObjectId to string and handle NaN values in nested structures."""
        import math

        if isinstance(obj, ObjectId):
            return str(obj)
        elif isinstance(obj, float):
            # Handle NaN, infinity, and -infinity
            if math.isnan(obj) or math.isinf(obj):
                return None
            return obj
        elif isinstance(obj, dict):
            return {key: convert_objectid(value) for key, value in obj.items()}
        elif isinstance(obj, list):
            return [convert_objectid(item) for item in obj]
        else:
            return obj

    try:
        conversation = conversations_collection.find_one(
            {
                "conversation_id": conversation_id,
                "user_id": user_id,
            }
        )

        if not conversation:
            conversation = conversations_collection.find_one(
                {
                    "conversation_id": conversation_id,
                    "is_shared": True,
                }
            )

        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")

        # Convert all ObjectId instances to strings recursively
        conversation = convert_objectid(conversation)

        messages = conversation.get("messages", [])

        response_data = {
            "conversation_id": conversation_id,
            "user_id": conversation.get("user_id"),
            "owner_user_id": conversation.get("user_id"),
            "messages": messages,
            "last_updated": conversation.get("last_updated"),
            "source_id": conversation.get("source_id"),
            "is_shared": bool(conversation.get("is_shared", False)),
        }

        # Only include doc_id if it exists
        if conversation.get("doc_id"):
            response_data["doc_id"] = conversation.get("doc_id")

        return response_data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving conversation: {str(e)}"
        )


@app.post(
    "/conversations/{user_id}/{conversation_id}/share",
    response_model=ShareConversationResponse,
)
async def share_conversation(user_id: str, conversation_id: str):
    """Mark a user-owned conversation as shareable."""
    try:
        conversation = conversations_collection.find_one(
            {
                "conversation_id": conversation_id,
                "user_id": user_id,
            }
        )

        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")

        shared_at = datetime.now(timezone.utc)
        conversations_collection.update_one(
            {
                "conversation_id": conversation_id,
                "user_id": user_id,
            },
            {
                "$set": {
                    "is_shared": True,
                    "shared_at": shared_at,
                }
            },
        )

        return ShareConversationResponse(
            conversation_id=conversation_id,
            user_id=user_id,
            is_shared=True,
            shared_at=shared_at,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error sharing conversation: {str(e)}"
        )


@app.get("/sources", response_model=SourcesResponse)
async def get_sources():
    """Get all available sources."""
    try:
        sources_cursor = db.sources.find({})
        sources = []

        for source in sources_cursor:
            sources.append(
                Source(
                    id=str(source["_id"]),
                    name=source.get("name", ""),
                    url=source.get("url"),
                    description=source.get("description"),
                )
            )

        return SourcesResponse(sources=sources)
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving sources: {str(e)}"
        )


@app.get("/sources/{source_id}/documents", response_model=DocumentsResponse)
async def get_source_documents(
    source_id: str,
    chapters: Optional[str] = Query(
        None,
        description="Comma-separated list of chapter numbers (for MCL sources, e.g., '12,14,13')",
    ),
    statutes: Optional[str] = Query(
        None,
        description="Comma-separated list of statute names (for MCL sources, e.g., 'Act 78 of 1945,Act 100 of 2000')",
    ),
    sections: Optional[str] = Query(
        None,
        description="Comma-separated list of section numbers (for MCL sources, e.g., '101,4023,12.3')",
    ),
    departments: Optional[str] = Query(
        None, description="Comma-separated list of department names (for MAC sources)"
    ),
    bureaus: Optional[str] = Query(
        None, description="Comma-separated list of bureau names (for MAC sources)"
    ),
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(
        20, ge=1, le=100, description="Number of documents per page"
    ),
):
    """
    Get filtered documents from a source based on hierarchical filters with pagination.

    For Michigan Compiled Laws (MCL):
    - chapters: Comma-separated chapter numbers (e.g., '12,14,13')
    - statutes: Comma-separated statute names / act_info.act_document (e.g., 'Act 78 of 1945')
    - sections: Comma-separated section numbers (e.g., '101,4023,12.3')
    - Can use all filters together (AND logic)

    For Michigan Administrative Code (MAC):
    - departments: Comma-separated department names
    - bureaus: Comma-separated bureau names
    - Can use both filters together (AND logic)

    If page number exceeds total pages, returns the last page.
    Always returns documents matching the filters.
    """
    try:
        # Validate source_id format
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        # Get the source
        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        # Get the collection for this source
        collection, collection_name = get_collection_for_source(source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source collection not found")

        # Build match query based on source type
        match_query = {"source_id": source_obj_id}

        # Handle Michigan Compiled Laws (MCL)
        if collection_name == "mcl_sections":
            # Parse comma-separated chapters
            if chapters is not None and chapters.strip():
                chapters_list = [ch.strip() for ch in chapters.split(",") if ch.strip()]
                if chapters_list:
                    match_query["chapter"] = {"$in": chapters_list}

            # Parse comma-separated statutes (act_info.act_document)
            if statutes is not None and statutes.strip():
                from urllib.parse import unquote

                statutes_list = [
                    unquote(stat.strip())
                    for stat in statutes.split(",")
                    if stat.strip()
                ]
                if statutes_list:
                    match_query["act_info.act_document"] = {"$in": statutes_list}

            # Parse comma-separated sections
            if sections is not None and sections.strip():
                sections_list = [
                    sec.strip() for sec in sections.split(",") if sec.strip()
                ]
                if sections_list:
                    match_query["section_number"] = {"$in": sections_list}

        # Handle Michigan Administrative Code (MAC)
        elif collection_name == "admin_codes":
            # Parse comma-separated departments
            if departments is not None and departments.strip():
                from urllib.parse import unquote

                departments_list = [
                    unquote(dept.strip())
                    for dept in departments.split(",")
                    if dept.strip()
                ]
                if departments_list:
                    match_query["department"] = {"$in": departments_list}

            # Parse comma-separated bureaus
            if bureaus is not None and bureaus.strip():
                from urllib.parse import unquote

                bureaus_list = [
                    unquote(bureau.strip())
                    for bureau in bureaus.split(",")
                    if bureau.strip()
                ]
                if bureaus_list:
                    match_query["bureau"] = {"$in": bureaus_list}
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Source type '{collection_name}' is not supported. Only 'mcl_sections' and 'admin_codes' are supported.",
            )

        # Get total count
        total_count = collection.count_documents(match_query)

        # Calculate total pages and adjust page if out of range
        total_pages = (
            (total_count + page_size - 1) // page_size if total_count > 0 else 1
        )
        if page > total_pages and total_pages > 0:
            page = total_pages

        # Calculate skip value for pagination
        skip = (page - 1) * page_size

        # Get paginated documents with conditional field exclusions per collection
        # - For MCL (mcl_sections): exclude large text field `content`
        # - For Admin Codes (admin_codes): exclude `html_content.text_content`
        # - For all: exclude `html_content.html_content`
        projection = {"html_content.html_content": 0}
        if collection_name == "mcl_sections":
            projection["content"] = 0
        elif collection_name == "admin_codes":
            projection["html_content.text_content"] = 0

        documents_cursor = (
            collection.find(match_query, projection)
            .sort("_id", 1)  # Sort by _id for consistent pagination
            .skip(skip)
            .limit(page_size)
        )

        documents = []
        for doc in documents_cursor:
            # Convert ObjectId to string for JSON serialization
            doc_data = dict(doc)
            doc_data["_id"] = str(doc_data["_id"])
            if "source_id" in doc_data:
                doc_data["source_id"] = str(doc_data["source_id"])

            documents.append(Document(id=str(doc["_id"]), content=doc_data))

        return DocumentsResponse(
            documents=documents,
            total_count=total_count,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving documents: {str(e)}"
        )


@app.post("/sources/{source_id}/documents/filter", response_model=DocumentsResponse)
async def filter_source_documents(source_id: str, request: DocumentsFilterRequest):
    """
    Get filtered documents from a source based on hierarchical filters with pagination (POST version).

    For Michigan Compiled Laws (MCL):
    - chapters: List of chapter numbers (e.g., ["12", "14", "13"])
    - statutes: List of statute names / act_info.act_document (e.g., ["Act 78 of 1945"])
    - sections: List of section numbers (e.g., ["101", "4023", "12.3"])
    - Can use all filters together (AND logic)

    For Michigan Administrative Code (MAC):
    - departments: List of department names
    - bureaus: List of bureau names
    - Can use both filters together (AND logic)

    If page number exceeds total pages, returns the last page.
    Always returns documents matching the filters.

    **DATA ACCURACY RULES**
    - Do NOT perform mathematical calculations (e.g., summing columns in a table) yourself. LLMs often fail at arithmetic.
    - If a total is provided in the source text, cite it.
    - If no total is provided, either leave the total row blank or explicitly state "Total not provided in source."
    - Do NOT attempt to guess a "Grand Estimate" if the numbers do not add up.

    **SOURCE PRIORITIZATION RULES**
    - ALWAYS prioritize official Michigan government sources (.gov) over third-party aggregators (e.g., Legiscan, Ballotpedia, MLive).
    - If the same information is available from both a .gov source and a .com source, you MUST cite the .gov source.
    """
    try:
        # Validate source_id format
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        # Get the source
        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        # Get the collection for this source
        collection, collection_name = get_collection_for_source(source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source collection not found")

        # Build match query based on source type
        match_query = {"source_id": source_obj_id}

        # Handle Michigan Compiled Laws (MCL)
        if collection_name == "mcl_sections":
            # Filter by chapters
            if request.chapters:
                match_query["chapter"] = {"$in": request.chapters}

            # Filter by statutes (act_info.act_document)
            if request.statutes:
                match_query["act_info.act_document"] = {"$in": request.statutes}

            # Filter by sections
            if request.sections:
                match_query["section_number"] = {"$in": request.sections}

        # Handle Michigan Administrative Code (MAC)
        elif collection_name == "admin_codes":
            # Filter by departments
            if request.departments:
                match_query["department"] = {"$in": request.departments}

            # Filter by bureaus
            if request.bureaus:
                match_query["bureau"] = {"$in": request.bureaus}
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Source type '{collection_name}' is not supported. Only 'mcl_sections' and 'admin_codes' are supported.",
            )

        # Validate pagination
        page = max(1, request.page)
        page_size = max(1, min(100, request.page_size))

        # Get total count
        total_count = collection.count_documents(match_query)

        # Calculate total pages and adjust page if out of range
        total_pages = (
            (total_count + page_size - 1) // page_size if total_count > 0 else 1
        )
        if page > total_pages and total_pages > 0:
            page = total_pages

        # Calculate skip value for pagination
        skip = (page - 1) * page_size

        # Get paginated documents with conditional field exclusions per collection
        # - For MCL (mcl_sections): exclude large text field `content`
        # - For Admin Codes (admin_codes): exclude `html_content.text_content`
        # - For all: exclude `html_content.html_content`
        projection = {"html_content.html_content": 0}
        if collection_name == "mcl_sections":
            projection["content"] = 0
        elif collection_name == "admin_codes":
            projection["html_content.text_content"] = 0

        documents_cursor = (
            mackinac_research_main_collection.find(match_query, projection)
            .sort("_id", 1)  # Sort by _id for consistent pagination
            .skip(skip)
            .limit(page_size)
        )

        documents = []
        for doc in documents_cursor:
            # Convert ObjectId to string for JSON serialization
            doc_data = dict(doc)
            doc_data["_id"] = str(doc_data["_id"])
            if "source_id" in doc_data:
                doc_data["source_id"] = str(doc_data["source_id"])

            documents.append(Document(id=str(doc["_id"]), content=doc_data))

        return DocumentsResponse(
            documents=documents,
            total_count=total_count,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error filtering documents: {str(e)}"
        )


@app.post(
    "/summary/{doc_id}",
    response_model=DocumentSummaryResponse,
)
async def generate_document_summary(
    doc_id: str,
    force_regenerate: bool = Query(
        False, description="Force regeneration of summary even if one already exists"
    ),
):
    """Generate a summary for a specific document using the latest agent for the source."""
    try:
        # Get the appropriate collection based on source_id
        source_id = "68c1939a77ac17aa078792a3"
        collection, collection_name = get_collection_for_source(source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source not found")

        # Find the specific document
        try:
            doc_object_id = ObjectId(doc_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid document ID format")

        logger.info(f"Finding document: {doc_object_id}")
        document = collection.find_one(
            {"_id": doc_object_id},
            {"html_content.html_content": 0},  # Exclude this field
        )

        if not document:
            logger.error(f"Document not found: {doc_id}")
            raise HTTPException(status_code=404, detail="Document not found")

        # Get the latest agent for this source
        agent = agents_collection.find_one(
            {"source_id": source_id},
            sort=[("date_created", -1)],  # Get the most recent agent
        )

        # Create a unique summary key based on whether agent is used
        summary_key = (
            "ai_summary" if not agent else f"ai_summary_agent_{str(agent['_id'])}"
        )
        timestamp_key = (
            "summary_timestamp"
            if not agent
            else f"summary_timestamp_agent_{str(agent['_id'])}"
        )

        # Check if summary already exists and we're not forcing regeneration
        if (
            not force_regenerate
            and document.get(summary_key)
            and document.get(timestamp_key)
        ):
            return DocumentSummaryResponse(
                document_id=doc_id,
                source_id=source_id,
                summary=document[summary_key],
                timestamp=document[timestamp_key],
            )

        # Convert document to string format for summarization
        # Remove ObjectId fields and convert to readable text
        doc_copy = dict(document)
        doc_copy.pop("_id", None)
        doc_copy.pop("source_id", None)

        # Remove all existing summaries and timestamps from content
        keys_to_remove = [
            key
            for key in doc_copy.keys()
            if key.startswith(("ai_summary", "summary_timestamp"))
        ]
        for key in keys_to_remove:
            doc_copy.pop(key, None)

        # Format document content for summarization
        document_text = ""
        for key, value in doc_copy.items():
            if isinstance(value, dict):
                # Handle nested dictionaries (like html_content)
                for nested_key, nested_value in value.items():
                    document_text += f"{nested_key}: {nested_value}\n"
            else:
                document_text += f"{key}: {value}\n"

        # Generate summary using appropriate DSPy signature
        if agent:
            # Use agent-specific summarizer
            summarizer = dspy.Predict(AgentDocumentSummarizer)
            with dspy.context(lm=llm):
                result = summarizer(
                    document_content=document_text,
                    agent_instructions=agent["instructions"],
                )
        else:
            # Use general summarizer
            summarizer = dspy.Predict(DocumentSummarizer)
            with dspy.context(lm=llm):
                result = summarizer(document_content=document_text)

        # Save the generated summary to the document
        current_timestamp = datetime.now(timezone.utc)
        update_data = {
            summary_key: result.summary,
            timestamp_key: current_timestamp,
        }

        collection.update_one(
            {"_id": doc_object_id},
            {"$set": update_data},
        )

        return DocumentSummaryResponse(
            document_id=doc_id,
            source_id=source_id,
            summary=result.summary,
            timestamp=current_timestamp,
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error generating document summary: {str(e)}"
        )


@app.post("/agents", response_model=Agent)
async def create_agent(request: AgentRequest):
    """Create a new agent tied to a specific source."""
    try:
        # Validate that the source exists
        try:
            source_obj_id = ObjectId(request.source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        current_time = datetime.now(timezone.utc)
        agent_data = {
            "user_id": request.user_id,
            "source_id": request.source_id,
            "name": request.name,
            "instructions": request.instructions,
            "description": request.description,
            "date_created": current_time,
            "date_updated": current_time,
        }

        result = agents_collection.insert_one(agent_data)
        agent_data["_id"] = result.inserted_id

        return Agent(
            id=str(result.inserted_id),
            user_id=agent_data["user_id"],
            source_id=agent_data["source_id"],
            name=agent_data["name"],
            instructions=agent_data["instructions"],
            description=agent_data["description"],
            date_created=agent_data["date_created"],
            date_updated=agent_data["date_updated"],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error creating agent: {str(e)}")


@app.get("/agents/{user_id}", response_model=AgentsResponse)
async def get_user_agents(user_id: str):
    """Get all agents for a specific user."""
    try:
        agents_cursor = agents_collection.find({"user_id": user_id}).sort(
            "date_created", -1
        )
        agents = []

        for agent in agents_cursor:
            agents.append(
                Agent(
                    id=str(agent["_id"]),
                    user_id=agent["user_id"],
                    source_id=agent.get("source_id"),  # Optional field
                    name=agent["name"],
                    instructions=agent["instructions"],
                    description=agent["description"],
                    date_created=agent["date_created"],
                    date_updated=agent["date_updated"],
                )
            )

        return AgentsResponse(agents=agents)
    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(
            status_code=500, detail=f"Error retrieving agents: {str(e)}"
        )


@app.get("/sources/{source_id}/agents", response_model=AgentsResponse)
async def get_source_agents(source_id: str):
    """Get all agents for a specific source."""
    try:
        # Validate source exists
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        agents_cursor = agents_collection.find({"source_id": source_id}).sort(
            "date_created", -1
        )
        agents = []

        for agent in agents_cursor:
            agents.append(
                Agent(
                    id=str(agent["_id"]),
                    user_id=agent["user_id"],
                    source_id=agent["source_id"],
                    name=agent["name"],
                    instructions=agent["instructions"],
                    description=agent["description"],
                    date_created=agent["date_created"],
                    date_updated=agent["date_updated"],
                )
            )

        return AgentsResponse(agents=agents)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving source agents: {str(e)}"
        )


@app.get("/sources/{source_id}/agents/latest", response_model=Agent)
async def get_latest_agent_by_source(source_id: str):
    """Get the latest agent for a specific source (most recent by date_created)."""
    try:
        # Validate source exists
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        # Get the most recent agent for this source
        latest_agent = agents_collection.find_one(
            {"source_id": source_id},
            sort=[
                ("date_created", -1)
            ],  # Sort by date_created descending, get first (latest)
        )

        if not latest_agent:
            raise HTTPException(
                status_code=404, detail="No agents found for this source"
            )

        return Agent(
            id=str(latest_agent["_id"]),
            user_id=latest_agent["user_id"],
            source_id=latest_agent["source_id"],
            name=latest_agent["name"],
            instructions=latest_agent["instructions"],
            description=latest_agent["description"],
            date_created=latest_agent["date_created"],
            date_updated=latest_agent["date_updated"],
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving latest agent for source: {str(e)}",
        )


@app.get("/agents/agent/{agent_id}", response_model=Agent)
async def get_agent(agent_id: str):
    """Get a specific agent by ID."""
    try:
        try:
            agent_obj_id = ObjectId(agent_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid agent ID format")

        agent = agents_collection.find_one({"_id": agent_obj_id})
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")

        return Agent(
            id=str(agent["_id"]),
            user_id=agent["user_id"],
            source_id=agent["source_id"],
            name=agent["name"],
            instructions=agent["instructions"],
            description=agent["description"],
            date_created=agent["date_created"],
            date_updated=agent["date_updated"],
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving agent: {str(e)}")


@app.put("/agents/{agent_id}", response_model=Agent)
async def update_agent(agent_id: str, request: AgentUpdateRequest):
    """Update an existing agent."""
    try:
        # Build update data
        update_data = {"date_updated": datetime.now(timezone.utc)}
        if request.name is not None:
            update_data["name"] = request.name
        if request.instructions is not None:
            update_data["instructions"] = request.instructions
        if request.description is not None:
            update_data["description"] = request.description

        # Update the agent
        result = agents_collection.update_one(
            {"_id": ObjectId(agent_id)}, {"$set": update_data}
        )

        if result.matched_count == 0:
            raise HTTPException(status_code=404, detail="Agent not found")

        # Get the updated agent
        updated_agent = agents_collection.find_one({"_id": ObjectId(agent_id)})

        return Agent(
            id=str(updated_agent["_id"]),
            user_id=updated_agent["user_id"],
            source_id=updated_agent["source_id"],
            name=updated_agent["name"],
            instructions=updated_agent["instructions"],
            description=updated_agent["description"],
            date_created=updated_agent["date_created"],
            date_updated=updated_agent["date_updated"],
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error updating agent: {str(e)}")


@app.delete("/agents/{agent_id}")
async def delete_agent(agent_id: str):
    """Delete an agent."""
    try:
        try:
            agent_obj_id = ObjectId(agent_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid agent ID format")

        result = agents_collection.delete_one({"_id": agent_obj_id})

        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Agent not found")

        return {"message": "Agent deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting agent: {str(e)}")


@app.get(
    "/agents/{agent_id}/conversations/{user_id}",
    response_model=AgentConversationsResponse,
)
async def get_agent_conversations(agent_id: str, user_id: str):
    """Get all conversations for a user that involved a specific agent."""
    try:
        # Validate agent_id format
        try:
            agent_obj_id = ObjectId(agent_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid agent ID format")

        # Verify agent exists and belongs to user
        agent = agents_collection.find_one({"_id": agent_obj_id})
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")

        if agent["user_id"] != user_id:
            raise HTTPException(status_code=403, detail="Agent access denied")

        # Find conversations where the agent was used
        # Query for conversations where messages.sources contains agent_id
        conversations = conversations_collection.find(
            {"user_id": user_id, "messages.sources.agent_id": agent_id},
            {
                "conversation_id": 1,
                "last_updated": 1,
                "messages": {"$slice": -1},  # Get only the last message for preview
            },
        ).sort("last_updated", -1)

        conversation_summaries = []
        for conv in conversations:
            last_message = (
                conv.get("messages", [{}])[-1] if conv.get("messages") else {}
            )
            conversation_summaries.append(
                AgentConversationSummary(
                    conversation_id=conv["conversation_id"],
                    last_updated=conv.get("last_updated"),
                    last_message_preview=(
                        last_message.get("content", "")[:100] + "..."
                        if last_message.get("content", "")
                        else ""
                    ),
                    agent_name=agent["name"],
                )
            )

        return AgentConversationsResponse(
            agent_id=agent_id,
            agent_name=agent["name"],
            user_id=user_id,
            conversations=conversation_summaries,
            total_count=len(conversation_summaries),
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving agent conversations: {str(e)}"
        )


@app.post("/agent-chat", response_model=AgentChatResponse)
async def agent_chat(request: AgentChatRequest):
    """
    Chat endpoint for agent-based conversations using RAG from the agent's source.
    """
    import time

    start_time = time.time()
    try:
        # Generate conversation_id if not provided
        conversation_id = request.conversation_id or str(uuid.uuid4())

        # Retrieve conversation history
        conversation_history = get_conversation_history(
            request.user_id, conversation_id, limit=10
        )

        # Try to retrieve file context from conversation history
        file_context = ""
        if conversation_history:
            file_context = get_last_file_context(conversation_history)
            if file_context:
                print(
                    f"Retrieved file context from conversation history - {len(file_context)} characters"
                )

        # Format conversation history
        history_text = format_conversation_history(conversation_history)

        # Get the agent
        try:
            agent_obj_id = ObjectId(request.agent_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid agent ID format")

        agent = agents_collection.find_one({"_id": agent_obj_id})
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")

        # Verify agent belongs to user
        # if agent["user_id"] != request.user_id:
        #     raise HTTPException(status_code=403, detail="Agent access denied")

        # Get the vector store for the agent's source
        pinecone_index = get_pinecone_index_for_source(agent["source_id"])
        if not pinecone_index:
            raise HTTPException(
                status_code=404, detail="Source not found or missing pinecone_index"
            )

        vector_store = VectorStore(
            index_name=pinecone_index,
            pinecone_client=pinecone_client,
        )

        # Generate response using AgentChatResponseGenerator - let the agent decide when to search
        search_tools = SearchTools(vector_store=vector_store)
        previous_fetched_ids = get_conversation_fetched_ids(
            user_id=request.user_id, conversation_id=conversation_id
        )
        if previous_fetched_ids:
            search_tools.set_excluded_ids(previous_fetched_ids)
            logger.info(
                f"🚫 Excluding {len(previous_fetched_ids)} previously fetched IDs from Pinecone search"
            )

        agent_chat_generator = AgentChatResponseGenerator(
            vector_store=vector_store, search_tools=search_tools
        )
        with dspy.context(lm=llm):
            result = agent_chat_generator(
                agent_instructions=agent["instructions"],
                conversation_history=history_text,
                user_question=request.query,
            )

        # Get sources from any searches the agent performed
        sources_for_storage = agent_chat_generator.get_sources()

        # Save user message to conversation with file context
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="user",
            content=request.query,
            source_id=agent["source_id"],
            file_context=file_context if file_context else None,
        )

        # Save agent response to conversation
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="assistant",
            content=result.answer,
            sources=sources_for_storage,
            source_id=agent["source_id"],
        )

        end_time = time.time()
        total_time = end_time - start_time
        print(f"Agent chat endpoint completed in {total_time:.2f} seconds")

        return AgentChatResponse(
            conversation_id=conversation_id,
            response=result.answer,
            agent_name=agent["name"],
            sources=sources_for_storage,
            timestamp=datetime.now(timezone.utc),
        )

    except HTTPException:
        raise
    except Exception as e:
        end_time = time.time()
        total_time = end_time - start_time
        print(f"Agent chat endpoint failed after {total_time:.2f} seconds: {str(e)}")
        raise HTTPException(
            status_code=500, detail=f"Error processing agent chat request: {str(e)}"
        )


@app.post("/feed-chat", response_model=FeedChatResponse)
async def feed_chat(request: FeedChatRequest):
    """
    Feed chat endpoint that processes user queries with a specific document context without RAG.
    Uses the latest agent for the source to provide specialized responses.
    """
    try:
        # Generate conversation_id if not provided
        conversation_id = request.conversation_id or str(uuid.uuid4())

        # Retrieve conversation history
        conversation_history = get_conversation_history(
            request.user_id, conversation_id, limit=10
        )

        # Try to retrieve file context from conversation history
        file_context = ""
        if conversation_history:
            file_context = get_last_file_context(conversation_history)
            if file_context:
                print(
                    f"Retrieved file context from conversation history - {len(file_context)} characters"
                )

        # Format conversation history
        history_text = format_conversation_history(conversation_history)

        # Get the appropriate collection based on source_id
        collection, collection_name = get_collection_for_source(request.source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source not found")

        # Find the specific document
        try:
            doc_object_id = ObjectId(request.doc_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid document ID format")

        document = collection.find_one(
            {"_id": doc_object_id, "source_id": ObjectId(request.source_id)},
            {"html_content.html_content": 0},  # Exclude large HTML content field
        )

        if not document:
            raise HTTPException(status_code=404, detail="Document not found")

        # Get the latest agent for this source
        agent = agents_collection.find_one(
            {"source_id": request.source_id},
            sort=[("date_created", -1)],  # Get the most recent agent
        )

        # Convert document to string format for the chat
        doc_copy = dict(document)
        doc_copy.pop("_id", None)
        doc_copy.pop("source_id", None)

        # Remove summary fields from content to avoid confusion
        keys_to_remove = [
            key
            for key in doc_copy.keys()
            if key.startswith(("ai_summary", "summary_timestamp"))
        ]
        for key in keys_to_remove:
            doc_copy.pop(key, None)

        # Format document content for chat
        document_text = ""
        for key, value in doc_copy.items():
            if isinstance(value, dict):
                # Handle nested dictionaries (like html_content)
                for nested_key, nested_value in value.items():
                    if nested_key != "html_content":  # Skip the large HTML content
                        document_text += f"{nested_key}: {nested_value}\n"
            else:
                document_text += f"{key}: {value}\n"

        # Generate response using the FeedChatWithDocument signature
        feed_chat_predictor = dspy.Predict(FeedChatWithDocument)

        with dspy.context(lm=llm):
            if agent:
                # Use agent-specific instructions
                result = feed_chat_predictor(
                    document_content=document_text,
                    agent_instructions=agent["instructions"],
                    conversation_history=history_text,
                    user_question=request.query,
                )
                agent_name = agent["name"]
            else:
                # Use general instructions if no agent exists
                result = feed_chat_predictor(
                    document_content=document_text,
                    agent_instructions="You are a helpful assistant analyzing Michigan policy documents. Provide accurate, informative responses based on the document content.",
                    conversation_history=history_text,
                    user_question=request.query,
                )
                agent_name = None

        # Save user message to conversation with file context
        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="user",
            content=request.query,
            source_id=request.source_id,
            doc_id=request.doc_id,
            file_context=file_context if file_context else None,
        )

        # Save assistant response to conversation
        # Create source information for the specific document used
        document_source = {
            "document_id": request.doc_id,
            "source_id": request.source_id,
            "document_title": doc_copy.get("title", "Unknown Document"),
            "agent_id": str(agent["_id"]) if agent else None,
        }

        save_message_to_conversation(
            user_id=request.user_id,
            conversation_id=conversation_id,
            role="assistant",
            content=result.answer,
            sources=[document_source],
            source_id=request.source_id,
            doc_id=request.doc_id,
        )

        return FeedChatResponse(
            conversation_id=conversation_id,
            response=result.answer,
            document_id=request.doc_id,
            source_id=request.source_id,
            agent_name=agent_name,
            timestamp=datetime.now(timezone.utc),
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error processing feed chat request: {str(e)}"
        )


@app.post(
    "/sources/{source_id}/documents/{doc_id}/commentary",
    response_model=DocumentCommentaryResponse,
)
async def generate_document_commentary(
    source_id: str,
    doc_id: str,
    force_regenerate: bool = Query(
        False,
        description="Force regeneration of commentary even if cached version exists",
    ),
):
    """Generate commentary on a specific document using all available commentary agents with caching."""
    try:
        # Get the appropriate collection based on source_id
        collection, collection_name = get_collection_for_source(source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source not found")

        # Find the specific document
        try:
            doc_object_id = ObjectId(doc_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid document ID format")

        document = collection.find_one(
            {"_id": doc_object_id, "source_id": ObjectId(source_id)},
            {"html_content.html_content": 0},  # Exclude large HTML content field
        )

        if not document:
            raise HTTPException(status_code=404, detail="Document not found")

        # Get all commentary agents
        agents_cursor = commentary_agents_collection.find({}).sort("date_created", -1)
        agents = list(agents_cursor)

        if not agents:
            return DocumentCommentaryResponse(
                document_id=doc_id,
                source_id=source_id,
                commentaries=[],
                timestamp=datetime.now(timezone.utc),
                cached=False,
            )

        # Filter agents to only include those tied to this source or agents without source_id (for backward compatibility)
        source_specific_agents = [
            agent
            for agent in agents
            if agent.get("source_id") == source_id or agent.get("source_id") is None
        ]

        if not source_specific_agents:
            return DocumentCommentaryResponse(
                document_id=doc_id,
                source_id=source_id,
                commentaries=[],
                timestamp=datetime.now(timezone.utc),
                cached=False,
            )

        # Generate hash of current agent IDs (using filtered agents)
        agent_ids = [str(agent["_id"]) for agent in source_specific_agents]
        agent_ids_hash = generate_agent_ids_hash(agent_ids)

        # Check if we have cached commentary for this document and agent configuration
        if not force_regenerate:
            cached_commentary = commentary_cache_collection.find_one(
                {
                    "document_id": doc_id,
                    "source_id": source_id,
                    "agent_ids_hash": agent_ids_hash,
                }
            )

            if cached_commentary:
                # Update access timestamp
                commentary_cache_collection.update_one(
                    {"_id": cached_commentary["_id"]},
                    {"$set": {"date_accessed": datetime.now(timezone.utc)}},
                )

                # Return cached commentary
                return DocumentCommentaryResponse(
                    document_id=doc_id,
                    source_id=source_id,
                    commentaries=[
                        CommentaryResult(**commentary)
                        for commentary in cached_commentary["commentaries"]
                    ],
                    timestamp=cached_commentary["date_created"],
                    cached=True,
                )

        # Convert document to string format for commentary generation
        doc_copy = dict(document)
        doc_copy.pop("_id", None)
        doc_copy.pop("source_id", None)

        # Remove summary fields and commentary fields from content to avoid confusion
        keys_to_remove = [
            key
            for key in doc_copy.keys()
            if key.startswith(("ai_summary", "summary_timestamp", "commentary_"))
        ]
        for key in keys_to_remove:
            doc_copy.pop(key, None)

        # Format document content for commentary
        document_text = ""
        for key, value in doc_copy.items():
            if isinstance(value, dict):
                # Handle nested dictionaries (like html_content)
                for nested_key, nested_value in value.items():
                    if nested_key != "html_content":  # Skip the large HTML content
                        document_text += f"{nested_key}: {nested_value}\n"
            else:
                document_text += f"{key}: {value}\n"

        # Generate commentary using each agent
        commentaries = []
        commentary_predictor = dspy.Predict(CommentaryGenerator)

        for agent in source_specific_agents:  # Iterate over filtered agents
            try:
                with dspy.context(lm=llm):
                    result = commentary_predictor(
                        document_content=document_text,
                        agent_instructions=agent["instructions"],
                    )

                commentaries.append(
                    CommentaryResult(
                        agent_name=agent["name"], commentary=result.commentary
                    )
                )
            except Exception as e:
                # Log error but continue with other agents
                print(f"Error generating commentary for agent {agent['name']}: {e}")
                commentaries.append(
                    CommentaryResult(
                        agent_name=agent["name"],
                        commentary=f"Error generating commentary: {str(e)}",
                    )
                )

        # Cache the generated commentary
        current_timestamp = datetime.now(timezone.utc)
        cache_data = {
            "document_id": doc_id,
            "source_id": source_id,
            "commentaries": [commentary.dict() for commentary in commentaries],
            "agent_ids_hash": agent_ids_hash,
            "date_created": current_timestamp,
            "date_accessed": current_timestamp,
        }

        # Remove any existing cache for this document/source/agent combination
        commentary_cache_collection.delete_many(
            {
                "document_id": doc_id,
                "source_id": source_id,
                "agent_ids_hash": agent_ids_hash,
            }
        )

        # Insert new cache entry
        commentary_cache_collection.insert_one(cache_data)

        return DocumentCommentaryResponse(
            document_id=doc_id,
            source_id=source_id,
            commentaries=commentaries,
            timestamp=current_timestamp,
            cached=False,
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error generating document commentary: {str(e)}"
        )


# Commentary Agents Endpoints


@app.post("/commentary-agents", response_model=CommentaryAgent)
async def create_commentary_agent(request: CommentaryAgentRequest):
    """Create a new commentary agent."""
    try:
        current_time = datetime.now(timezone.utc)
        agent_data = {
            "name": request.name,
            "description": request.description,
            "instructions": request.instructions,
            "source_id": request.source_id,  # Add source_id to agent data
            "date_created": current_time,
            "date_updated": current_time,
        }

        result = commentary_agents_collection.insert_one(agent_data)
        agent_data["_id"] = result.inserted_id

        return CommentaryAgent(
            id=str(result.inserted_id),
            name=agent_data["name"],
            description=agent_data["description"],
            instructions=agent_data["instructions"],
            source_id=agent_data["source_id"],  # Include source_id in response
            date_created=agent_data["date_created"],
            date_updated=agent_data["date_updated"],
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error creating commentary agent: {str(e)}"
        )


@app.get("/commentary-agents", response_model=CommentaryAgentsResponse)
async def get_commentary_agents(
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(20, ge=1, le=100, description="Number of agents per page"),
    source_id: Optional[str] = Query(None, description="Filter by source ID"),
):
    """Get all commentary agents with optional filtering by source_id and pagination."""
    try:
        # Build filter query
        filter_query = {}
        if source_id:
            filter_query["source_id"] = source_id

        # Calculate skip value for pagination
        skip = (page - 1) * page_size

        # Get total count for pagination info
        total_count = commentary_agents_collection.count_documents(filter_query)

        # Get paginated agents
        agents_cursor = (
            commentary_agents_collection.find(filter_query)
            .sort("date_created", -1)
            .skip(skip)
            .limit(page_size)
        )

        agents = []

        for agent in agents_cursor:
            agents.append(
                CommentaryAgent(
                    id=str(agent["_id"]),
                    name=agent["name"],
                    description=agent["description"],
                    instructions=agent["instructions"],
                    source_id=agent.get("source_id"),
                    date_created=agent["date_created"],
                    date_updated=agent["date_updated"],
                )
            )

        return CommentaryAgentsResponse(agents=agents, total_count=total_count)
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving commentary agents: {str(e)}"
        )


@app.get("/commentary-agents/{agent_id}", response_model=CommentaryAgent)
async def get_commentary_agent(agent_id: str):
    """Get a specific commentary agent by ID."""
    try:
        try:
            agent_obj_id = ObjectId(agent_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid agent ID format")

        agent = commentary_agents_collection.find_one({"_id": agent_obj_id})
        if not agent:
            raise HTTPException(status_code=404, detail="Commentary agent not found")

        return CommentaryAgent(
            id=str(agent["_id"]),
            name=agent["name"],
            description=agent["description"],
            instructions=agent["instructions"],
            source_id=agent.get("source_id"),  # Include source_id in response
            date_created=agent["date_created"],
            date_updated=agent["date_updated"],
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving commentary agent: {str(e)}"
        )


@app.put("/commentary-agents/{agent_id}", response_model=CommentaryAgent)
async def update_commentary_agent(agent_id: str, request: CommentaryAgentUpdateRequest):
    """Update an existing commentary agent."""
    try:
        # Build update data
        update_data = {"date_updated": datetime.now(timezone.utc)}
        if request.name is not None:
            update_data["name"] = request.name
        if request.description is not None:
            update_data["description"] = request.description
        if request.instructions is not None:
            update_data["instructions"] = request.instructions
        if request.source_id is not None:
            update_data["source_id"] = request.source_id

        # Update the agent
        result = commentary_agents_collection.update_one(
            {"_id": ObjectId(agent_id)}, {"$set": update_data}
        )

        if result.matched_count == 0:
            raise HTTPException(status_code=404, detail="Commentary agent not found")

        # Get the updated agent
        updated_agent = commentary_agents_collection.find_one(
            {"_id": ObjectId(agent_id)}
        )

        return CommentaryAgent(
            id=str(updated_agent["_id"]),
            name=updated_agent["name"],
            description=updated_agent["description"],
            instructions=updated_agent["instructions"],
            source_id=updated_agent.get("source_id"),  # Include source_id in response
            date_created=updated_agent["date_created"],
            date_updated=updated_agent["date_updated"],
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error updating commentary agent: {str(e)}"
        )


@app.delete("/commentary-agents/{agent_id}")
async def delete_commentary_agent(agent_id: str):
    """Delete a commentary agent."""
    try:
        try:
            agent_obj_id = ObjectId(agent_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid agent ID format")

        result = commentary_agents_collection.delete_one({"_id": agent_obj_id})

        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Commentary agent not found")

        return {"message": "Commentary agent deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error deleting commentary agent: {str(e)}"
        )


@app.get(
    "/sources/{source_id}/commentary-agents", response_model=CommentaryAgentsResponse
)
async def get_source_commentary_agents(source_id: str):
    """Get all commentary agents for a specific source."""
    try:
        # Validate source exists
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        # Get commentary agents for this source and agents without source_id (for backward compatibility)
        agents_cursor = commentary_agents_collection.find(
            {
                "$or": [
                    {"source_id": source_id},
                    {"source_id": {"$exists": False}},
                    {"source_id": None},
                ]
            }
        ).sort("date_created", -1)

        agents = []

        for agent in agents_cursor:
            agents.append(
                CommentaryAgent(
                    id=str(agent["_id"]),
                    name=agent["name"],
                    description=agent["description"],
                    instructions=agent["instructions"],
                    source_id=agent.get("source_id"),
                    date_created=agent["date_created"],
                    date_updated=agent["date_updated"],
                )
            )

        return CommentaryAgentsResponse(agents=agents, total_count=len(agents))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving source commentary agents: {str(e)}",
        )


# Commentary Cache Management Endpoints


@app.get("/commentary-cache", response_model=CommentaryCacheResponse)
async def get_commentary_cache(
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(
        20, ge=1, le=100, description="Number of cache entries per page"
    ),
    source_id: Optional[str] = Query(None, description="Filter by source ID"),
    document_id: Optional[str] = Query(None, description="Filter by document ID"),
):
    """Get paginated commentary cache entries with optional filtering."""
    try:
        # Build filter query
        filter_query = {}
        if source_id:
            filter_query["source_id"] = source_id
        if document_id:
            filter_query["document_id"] = document_id

        # Calculate skip value for pagination
        skip = (page - 1) * page_size

        # Get total count for pagination info
        total_count = commentary_cache_collection.count_documents(filter_query)

        # Get paginated cache entries
        cache_cursor = (
            commentary_cache_collection.find(filter_query)
            .sort("date_accessed", -1)  # Sort by most recently accessed
            .skip(skip)
            .limit(page_size)
        )

        caches = []
        for cache_entry in cache_cursor:
            caches.append(
                CommentaryCache(
                    id=str(cache_entry["_id"]),
                    document_id=cache_entry["document_id"],
                    source_id=cache_entry["source_id"],
                    commentaries=[
                        CommentaryResult(**commentary)
                        for commentary in cache_entry["commentaries"]
                    ],
                    agent_ids_hash=cache_entry["agent_ids_hash"],
                    date_created=cache_entry["date_created"],
                    date_accessed=cache_entry["date_accessed"],
                )
            )

        return CommentaryCacheResponse(caches=caches, total_count=total_count)
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving commentary cache: {str(e)}"
        )


@app.get("/commentary-cache/{cache_id}", response_model=CommentaryCache)
async def get_commentary_cache_entry(cache_id: str):
    """Get a specific commentary cache entry by ID."""
    try:
        try:
            cache_obj_id = ObjectId(cache_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid cache ID format")

        cache_entry = commentary_cache_collection.find_one({"_id": cache_obj_id})
        if not cache_entry:
            raise HTTPException(
                status_code=404, detail="Commentary cache entry not found"
            )

        return CommentaryCache(
            id=str(cache_entry["_id"]),
            document_id=cache_entry["document_id"],
            source_id=cache_entry["source_id"],
            commentaries=[
                CommentaryResult(**commentary)
                for commentary in cache_entry["commentaries"]
            ],
            agent_ids_hash=cache_entry["agent_ids_hash"],
            date_created=cache_entry["date_created"],
            date_accessed=cache_entry["date_accessed"],
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving commentary cache entry: {str(e)}"
        )


@app.delete("/commentary-cache/{cache_id}")
async def delete_commentary_cache_entry(cache_id: str):
    """Delete a specific commentary cache entry."""
    try:
        try:
            cache_obj_id = ObjectId(cache_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid cache ID format")

        result = commentary_cache_collection.delete_one({"_id": cache_obj_id})

        if result.deleted_count == 0:
            raise HTTPException(
                status_code=404, detail="Commentary cache entry not found"
            )

        return {"message": "Commentary cache entry deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error deleting commentary cache entry: {str(e)}"
        )


@app.delete("/commentary-cache")
async def clear_commentary_cache(
    source_id: Optional[str] = Query(
        None, description="Clear cache for specific source ID only"
    ),
    document_id: Optional[str] = Query(
        None, description="Clear cache for specific document ID only"
    ),
    confirm: bool = Query(
        False, description="Confirmation flag required to clear cache"
    ),
):
    """Clear commentary cache entries with optional filtering."""
    try:
        if not confirm:
            raise HTTPException(
                status_code=400,
                detail="Confirmation required. Add ?confirm=true to clear cache.",
            )

        # Build filter query
        filter_query = {}
        if source_id:
            filter_query["source_id"] = source_id
        if document_id:
            filter_query["document_id"] = document_id

        # Delete matching entries
        result = commentary_cache_collection.delete_many(filter_query)

        filter_desc = ""
        if source_id and document_id:
            filter_desc = f" for source {source_id} and document {document_id}"
        elif source_id:
            filter_desc = f" for source {source_id}"
        elif document_id:
            filter_desc = f" for document {document_id}"

        return {
            "message": f"Successfully deleted {result.deleted_count} commentary cache entries{filter_desc}"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error clearing commentary cache: {str(e)}"
        )


def clean_nan_values(obj: Any) -> Any:
    """
    Recursively clean NaN values from dictionaries and lists to make them JSON serializable.
    Replaces NaN values with None.
    """
    if isinstance(obj, dict):
        return {k: clean_nan_values(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [clean_nan_values(item) for item in obj]
    elif isinstance(obj, float):
        # Check if it's NaN (NaN != NaN is True)
        if math.isnan(obj) or obj != obj:
            return None
        return obj
    else:
        return obj


@app.get("/documents/{doc_id}")
async def get_document(
    doc_id: str,
    include_html_content: bool = Query(
        False, description="Include HTML content (may be large)"
    ),
):
    """
    Get a specific document by ID from the hardcoded source.
    The source_id is hardcoded to 68c1939a77ac17aa078792a3 which contains both MCL and Admin Code documents.
    """
    try:
        # set the include_html_content to True
        include_html_content = True

        # Hardcoded source_id as requested
        source_id = "68c1939a77ac17aa078792a3"

        # Get the appropriate collection based on source_id
        collection, collection_name = get_collection_for_source(source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source not found")

        # log the collection found
        # INSERT_YOUR_CODE
        # Log the collection and collection name for debugging or traceability.
        import logging

        logging.info(
            f"Using collection: {collection_name} ({collection.name}) for source_id {source_id}"
        )

        # Find the specific document
        try:
            doc_object_id = ObjectId(doc_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid document ID format")

        # Build projection to exclude large fields unless requested
        projection = {}
        if not include_html_content:
            projection["html_content.html_content"] = 0

        document = collection.find_one({"_id": doc_object_id}, projection)

        if not document:
            raise HTTPException(status_code=404, detail="Document not found")

        # Convert ObjectId to string for JSON serialization
        doc_data = dict(document)
        doc_data["_id"] = str(doc_data["_id"])
        if "source_id" in doc_data:
            doc_data["source_id"] = str(doc_data["source_id"])

        # Clean NaN values from doc_data to make it JSON serializable
        doc_data = clean_nan_values(doc_data)

        # Determine document type and format accordingly
        if doc_data["source"] == "Michigan Compiled Laws":
            # Michigan Compiled Laws format
            content = (
                "Source: Michigan Compiled Laws: <br>"
                + "Title: "
                + str(doc_data.get("title", ""))
                + "<br>"
                + "Content: "
                + str(doc_data.get("content", ""))
                + "<br>"
                + "Act Info: "
                + str(doc_data.get("act_info", {}))
            )
            formatted_doc = {
                "id": str(doc_data["_id"]),
                "source": "Michigan Compiled Laws",
                "content": content,
                "raw_data": doc_data,
            }
        elif doc_data["source"] == "Michigan Administrative Code":
            # Michigan Administrative Code format
            html_content = doc_data.get("html_content", {})
            content = f"""Source: Michigan Administrative Code:<br><br>
            Department: {doc_data.get('department', '')}<br><br>
            Bureau: {doc_data.get('bureau', '')}<br><br>
            Title: {doc_data.get('title', '')}<br><br>
            Content: {html_content.get('text_content', '') if isinstance(html_content, dict) else ''}<br><br>
            Start: {doc_data.get('start', '')}<br><br>
            End: {doc_data.get('end', '')}<br><br>
            Last Updated: {doc_data.get('last_updated', '')}"""
            formatted_doc = {
                "id": str(doc_data["_id"]),
                "source": "Michigan Administrative Code",
                "content": content,
                "raw_data": doc_data,
            }
        elif doc_data["source"] == "Mackinac Website Publications/Articles":
            # Mackinac Website Publications/Articles format
            # Note: The document uses 'Title' (capital T) not 'title'
            # keep only keys title content and authorlist

            title = doc_data.get("title", doc_data.get("Title", ""))
            html_content = doc_data.get("htmlcontent", "")
            author = doc_data.get("AuthorList", "") or "N/A"
            content_text = doc_data.get("content", "")
            media_list = doc_data.get("MediaList", "") or ""

            content = f"""Source: Mackinac Website Publications/Articles:<br><br>
            Title: {title}<br><br>
            Content: {content_text}<br><br>
            By: {author}"""
            formatted_doc = {
                "id": str(doc_data["_id"]),
                "source": "Mackinac Website Publications/Articles",
                "content": content,
                "raw_data": {
                    "title": title,
                    "content": content_text,
                    "html_content": html_content,
                    "authorlist": author,
                    "medialist": media_list,
                },
            }
        else:
            # Generic format for other collections
            formatted_doc = {
                "id": str(doc_data["_id"]),
                "source": "Unknown",
                "content": "",
                "raw_data": doc_data,
            }

        return formatted_doc

    except HTTPException as e:
        logger.info(f"Error retrieving document: {str(e)}")
        raise
    except Exception as e:
        logger.info(f"Error retrieving document: {str(e)}")
        raise HTTPException(
            status_code=500, detail=f"Error retrieving document: {str(e)}"
        )


@app.get("/sources/{source_id}/search")
async def search_source_documents(
    source_id: str,
    query: str = Query(..., description="Search query string"),
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(20, ge=1, le=100, description="Number of results per page"),
    limit: int = Query(
        100, ge=1, le=1000, description="Maximum number of results to return"
    ),
):
    """Search documents in a specific source using the source's search index."""
    try:
        # Validate source_id format
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        # Get the source and its search_index
        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        search_index = source.get("search_index")
        if not search_index:
            raise HTTPException(
                status_code=400, detail="Source does not have a search index configured"
            )

        # Get the collection for this source
        collection, collection_name = get_collection_for_source(source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source collection not found")

        # Build Atlas Search aggregation pipeline
        pipeline = []

        # Add $search stage
        search_stage = {
            "$search": {
                "index": search_index,
                "text": {"query": query, "path": {"wildcard": "*"}},
            }
        }
        pipeline.append(search_stage)

        # Add $match stage to filter by source_id
        match_stage = {"$match": {"source_id": source_obj_id}}
        pipeline.append(match_stage)

        # Add $addFields stage to include search score
        add_fields_stage = {"$addFields": {"search_score": {"$meta": "searchScore"}}}
        pipeline.append(add_fields_stage)

        # Define projection based on collection type
        project_fields = {"search_score": 1}

        if collection_name == "mcl_sections":
            # Only return specific fields for MCL sections
            project_fields.update(
                {"title": 1, "chapter": 1, "classification": 1, "act_info": 1}
            )
        elif collection_name == "admin_codes":
            # Only return specific fields for admin codes
            project_fields.update({"title": 1, "department": 1, "bureau": 1})
        else:
            # For other collections, exclude large HTML content
            project_fields["html_content.html_content"] = 0

        # Add $project stage
        project_stage = {"$project": project_fields}
        pipeline.append(project_stage)

        # Add pagination stages
        skip = (page - 1) * page_size
        pipeline.append({"$skip": skip})
        pipeline.append({"$limit": min(page_size, limit)})

        # Execute aggregation pipeline
        search_results = list(collection.aggregate(pipeline))

        # Get total count using a separate aggregation (Atlas Search doesn't support count with pagination easily)
        count_pipeline = [search_stage, match_stage, {"$count": "total"}]
        count_result = list(collection.aggregate(count_pipeline))
        total_count = count_result[0]["total"] if count_result else 0

        # Format results
        documents = []
        for doc in search_results:
            # Convert ObjectId to string for JSON serialization
            doc_data = dict(doc)
            doc_data["_id"] = str(doc_data["_id"])
            if "source_id" in doc_data:
                doc_data["source_id"] = str(doc_data["source_id"])

            documents.append(Document(id=str(doc["_id"]), content=doc_data))

        # Calculate pagination info
        total_pages = (total_count + page_size - 1) // page_size

        return {
            "source_id": source_id,
            "source_name": source.get("name", "Unknown"),
            "search_index": search_index,
            "query": query,
            "documents": documents,
            "total_count": total_count,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "results_returned": len(documents),
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error performing search: {str(e)}"
        )


@app.get("/sources/{source_id}/hierarchy")
async def get_source_hierarchy(
    source_id: str,
    chapter: Optional[str] = Query(
        None, description="Chapter number (for MCL sources)"
    ),
    statute: Optional[str] = Query(None, description="Statute (for MCL sources)"),
    department: Optional[str] = Query(
        None, description="Department name (for MAC sources)"
    ),
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(10, ge=1, le=500, description="Number of results per page"),
):
    """
    Get hierarchical data for a source based on filters with pagination.

    For Michigan Compiled Laws (MCL):
    - No filter: Returns unique chapters with descriptions (e.g., "Chapter 2 - STATE")
    - With chapter filter: Returns unique statutes with descriptions (e.g., "Act 78 of 1945 - STATE AREA (2.1-2.2)")
    - With chapter and statute filters: Returns unique sections with descriptions (e.g., "Section 2.1 - Area of state; basis.")

    For Michigan Administrative Code (MAC):
    - No filter: Returns unique departments (paginated)
    - With department filter: Returns unique bureaus for that department (paginated)
    """
    try:
        # Validate source_id format
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        # Get the source
        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        # Get the collection for this source
        collection, collection_name = get_collection_for_source(source_id)
        if collection is None or collection_name is None:
            raise HTTPException(status_code=404, detail="Source collection not found")

        source_name = source.get("name", "Unknown")

        # MCL Chapter Descriptions mapping
        MCL_CHAPTER_DESCRIPTIONS = {
            "1": "CONSTITUTION OF MICHIGAN OF 1963",
            "2": "STATE",
            "3": "FEDERAL AND INTERSTATE RELATIONS",
            "4": "LEGISLATURE",
            "5": "EMERGENCY APPROPRIATIONS",
            "6": "IMPEACHMENTS",
            "8": "STATUTES",
            "10": "GOVERNOR",
            "11": "SECRETARY OF STATE",
            "12": "STATE TREASURER",
            "13": "AUDITOR GENERAL",
            "14": "ATTORNEY GENERAL",
            "15": "PUBLIC OFFICERS AND EMPLOYEES",
            "16": "STATE ADMINISTRATIVE ORGANIZATION",
            "17": "AGRICULTURE",
            "18": "NATURAL RESOURCES AND ENVIRONMENTAL PROTECTION",
            "19": "PUBLIC HEALTH",
            "20": "MENTAL HEALTH",
            "21": "SOCIAL WELFARE",
            "22": "LABOR",
            "23": "STATE POLICE",
            "24": "MILITARY AFFAIRS",
            "25": "ECONOMIC DEVELOPMENT",
            "26": "HUMAN SERVICES",
            "28": "STATE BUILDINGS AND PROPERTY",
            "29": "STATE TRANSPORTATION",
            "30": "FINANCE",
            "32": "HISTORICAL ACTIVITIES",
            "35": "COUNTIES",
            "37": "TOWNSHIPS",
            "39": "CITIES",
            "41": "VILLAGES",
            "42": "COUNTY GOVERNMENT",
            "45": "TOWNSHIPS",
            "46": "PUBLIC UTILITIES",
            "51": "METROPOLITAN GOVERNMENT",
            "52": "URBAN RENEWAL",
            "53": "PLANNING AND ZONING",
            "54": "BUILDING LAWS",
            "55": "HOUSING",
            "56": "TAXATION",
            "57": "TAX INCREMENT FINANCE AUTHORITY",
            "58": "TAXATION",
            "59": "TAXATION",
            "60": "BONDS AND OTHER EVIDENCES OF INDEBTEDNESS",
            "62": "HIGHWAYS, STREETS, BRIDGES, AND CULVERTS",
            "67": "WATERS",
            "69": "SEWAGE DISPOSAL",
            "70": "GARBAGE AND REFUSE DISPOSAL",
            "71": "AIRPORTS",
            "72": "CEMETERIES",
            "73": "PARKS AND PLAYGROUNDS",
            "74": "LIBRARIES",
            "75": "MUSEUMS",
            "76": "FAIRS",
            "78": "MISCELLANEOUS PUBLIC PROPERTY",
            "85": "SOCIAL SECURITY",
            "91": "CHARITIES AND CHARITABLE INSTITUTIONS",
            "92": "HOSPITALS",
            "97": "RECREATION",
            "100": "FIRE PROTECTION",
            "105": "POLICE PROTECTION",
        }

        # Handle Michigan Compiled Laws (MCL)
        if collection_name == "mcl_sections":
            if chapter is None:
                # Return unique chapters with descriptions
                count_pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "chapter": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$chapter"}},
                    {"$count": "total"},
                ]
                count_result = list(collection.aggregate(count_pipeline))
                total_count = count_result[0]["total"] if count_result else 0

                total_pages = (
                    (total_count + page_size - 1) // page_size if total_count > 0 else 1
                )
                if page > total_pages and total_pages > 0:
                    page = total_pages

                skip = (page - 1) * page_size
                pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "chapter": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$chapter", "count": {"$sum": 1}}},
                    {"$project": {"chapter": "$_id", "count": 1, "_id": 0}},
                    {"$sort": {"chapter": 1}},
                    {"$skip": skip},
                    {"$limit": page_size},
                ]
                chapters_result = list(collection.aggregate(pipeline))
                chapters = []
                for item in chapters_result:
                    ch_num = item["chapter"]
                    description = MCL_CHAPTER_DESCRIPTIONS.get(ch_num, "")
                    chapters.append(
                        {
                            "chapter": ch_num,
                            "description": (
                                f"Chapter {ch_num} - {description}"
                                if description
                                else f"Chapter {ch_num}"
                            ),
                            "count": item["count"],
                        }
                    )

                return {
                    "source_id": source_id,
                    "source_name": source_name,
                    "source_type": "mcl",
                    "level": "chapters",
                    "data": chapters,
                    "total": total_count,
                    "page": page,
                    "page_size": page_size,
                    "total_pages": total_pages,
                    "results_returned": len(chapters),
                }
            elif statute is None:
                # Return unique statutes for the chapter with descriptions
                count_pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "chapter": chapter,
                            "act_info.act_description": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$act_info.act_description"}},
                    {"$count": "total"},
                ]
                count_result = list(collection.aggregate(count_pipeline))
                total_count = count_result[0]["total"] if count_result else 0

                total_pages = (
                    (total_count + page_size - 1) // page_size if total_count > 0 else 1
                )
                if page > total_pages and total_pages > 0:
                    page = total_pages

                skip = (page - 1) * page_size
                # Get statutes with section ranges
                pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "chapter": chapter,
                            "act_info.act_description": {"$exists": True, "$ne": None},
                        }
                    },
                    {
                        "$group": {
                            "_id": "$act_info.act_description",
                            "act_document": {"$first": "$act_info.act_document"},
                            "sections": {"$push": "$section_number"},
                        }
                    },
                    {
                        "$project": {
                            "statute": "$_id",
                            "act_document": 1,
                            "sections": 1,
                            "_id": 0,
                        }
                    },
                    {"$sort": {"statute": 1}},
                    {"$skip": skip},
                    {"$limit": page_size},
                ]
                statutes_result = list(collection.aggregate(pipeline))
                statutes = []
                for item in statutes_result:
                    act_desc = item.get("statute", "Unknown Statute")
                    act_doc = item.get("act_document", "")
                    sections = item.get("sections", [])

                    # Sort sections numerically (handle formats like "2.1", "12.3", etc.)
                    def sort_key(section_str):
                        try:
                            if "." in section_str:
                                parts = section_str.split(".")
                                if len(parts) == 2 and parts[1].isdigit():
                                    return float(parts[0]) * 10000 + float(parts[1])
                                else:
                                    return float(parts[0]) * 10000
                            else:
                                return float(section_str) * 10000
                        except:
                            return section_str

                    sections_sorted = sorted(sections, key=sort_key)

                    # Get section range
                    if sections_sorted:
                        min_section = sections_sorted[0]
                        max_section = sections_sorted[-1]
                        section_range = (
                            f"({min_section}-{max_section})"
                            if min_section != max_section
                            else f"({min_section})"
                        )
                    else:
                        section_range = ""

                    # Build description
                    if act_doc:
                        description = f"{act_doc} - {act_desc} {section_range}".strip()
                    else:
                        description = f"{act_desc} {section_range}".strip()

                    statutes.append(
                        {
                            "statute": act_desc,
                            "act_document": act_doc,
                            "description": description,
                            "section_count": len(sections),
                        }
                    )

                return {
                    "source_id": source_id,
                    "source_name": source_name,
                    "source_type": "mcl",
                    "level": "statutes",
                    "chapter": chapter,
                    "data": statutes,
                    "total": total_count,
                    "page": page,
                    "page_size": page_size,
                    "total_pages": total_pages,
                    "results_returned": len(statutes),
                }
            else:
                # Return unique sections for the chapter and statute with descriptions
                # URL decode the statute name
                from urllib.parse import unquote

                statute = unquote(statute)

                count_pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "chapter": chapter,
                            "act_info.act_description": statute,
                            "section_number": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$section_number"}},
                    {"$count": "total"},
                ]
                count_result = list(collection.aggregate(count_pipeline))
                total_count = count_result[0]["total"] if count_result else 0

                total_pages = (
                    (total_count + page_size - 1) // page_size if total_count > 0 else 1
                )
                if page > total_pages and total_pages > 0:
                    page = total_pages

                skip = (page - 1) * page_size
                pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "chapter": chapter,
                            "act_info.act_description": statute,
                            "section_number": {"$exists": True, "$ne": None},
                        }
                    },
                    {
                        "$group": {
                            "_id": "$section_number",
                            "title": {"$first": "$title"},
                        }
                    },
                    {"$project": {"section_number": "$_id", "title": 1, "_id": 0}},
                    {"$sort": {"section_number": 1}},
                    {"$skip": skip},
                    {"$limit": page_size},
                ]
                sections_result = list(collection.aggregate(pipeline))
                sections = []
                for item in sections_result:
                    section_num = item.get("section_number", "")
                    title = item.get("title", "")
                    description = (
                        f"Section {section_num} - {title}".strip()
                        if title
                        else f"Section {section_num}"
                    )

                    sections.append(
                        {
                            "section_number": section_num,
                            "title": title,
                            "description": description,
                        }
                    )

                return {
                    "source_id": source_id,
                    "source_name": source_name,
                    "source_type": "mcl",
                    "level": "sections",
                    "chapter": chapter,
                    "statute": statute,
                    "data": sections,
                    "total": total_count,
                    "page": page,
                    "page_size": page_size,
                    "total_pages": total_pages,
                    "results_returned": len(sections),
                }

        # Handle Michigan Administrative Code (MAC)
        elif collection_name == "admin_codes":
            if department is None:
                # Return unique departments with pagination
                # First, get total count
                count_pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "department": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$department"}},
                    {"$count": "total"},
                ]
                count_result = list(collection.aggregate(count_pipeline))
                total_count = count_result[0]["total"] if count_result else 0

                # Calculate total pages and adjust page if out of range
                total_pages = (
                    (total_count + page_size - 1) // page_size if total_count > 0 else 1
                )
                if page > total_pages and total_pages > 0:
                    page = total_pages

                # Get paginated departments
                skip = (page - 1) * page_size
                pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "department": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$department", "count": {"$sum": 1}}},
                    {"$project": {"department": "$_id", "count": 1, "_id": 0}},
                    {"$sort": {"department": 1}},
                    {"$skip": skip},
                    {"$limit": page_size},
                ]
                departments_result = list(collection.aggregate(pipeline))
                departments = [
                    {"department": item["department"], "count": item["count"]}
                    for item in departments_result
                ]

                return {
                    "source_id": source_id,
                    "source_name": source_name,
                    "source_type": "mac",
                    "level": "departments",
                    "data": departments,
                    "total": total_count,
                    "page": page,
                    "page_size": page_size,
                    "total_pages": total_pages,
                    "results_returned": len(departments),
                }
            else:
                # URL decode the department name in case it has special characters
                from urllib.parse import unquote

                department = unquote(department)

                # Return unique bureaus for the department with pagination
                # First, get total count
                count_pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "department": department,
                            "bureau": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$bureau"}},
                    {"$count": "total"},
                ]
                count_result = list(collection.aggregate(count_pipeline))
                total_count = count_result[0]["total"] if count_result else 0

                # Calculate total pages and adjust page if out of range
                total_pages = (
                    (total_count + page_size - 1) // page_size if total_count > 0 else 1
                )
                if page > total_pages and total_pages > 0:
                    page = total_pages

                # Get paginated bureaus
                skip = (page - 1) * page_size
                pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "department": department,
                            "bureau": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$bureau", "count": {"$sum": 1}}},
                    {"$project": {"bureau": "$_id", "count": 1, "_id": 0}},
                    {"$sort": {"bureau": 1}},
                    {"$skip": skip},
                    {"$limit": page_size},
                ]
                bureaus_result = list(collection.aggregate(pipeline))
                bureaus = [
                    {"bureau": item["bureau"], "count": item["count"]}
                    for item in bureaus_result
                ]

                return {
                    "source_id": source_id,
                    "source_name": source_name,
                    "source_type": "mac",
                    "level": "bureaus",
                    "department": department,
                    "data": bureaus,
                    "total": total_count,
                    "page": page,
                    "page_size": page_size,
                    "total_pages": total_pages,
                    "results_returned": len(bureaus),
                }
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Source type '{collection_name}' is not supported. Only 'mcl_sections' and 'admin_codes' are supported.",
            )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving hierarchy: {str(e)}"
        )


# Prompt Management Endpoints


@app.post("/prompt-templates", response_model=PromptTemplate)
async def create_prompt_template(request: PromptTemplateRequest):
    """Create a new prompt template."""
    try:
        template = prompt_manager.create_prompt_template(request)
        return template
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error creating prompt template: {str(e)}"
        )


@app.get("/prompt-templates", response_model=PromptTemplatesResponse)
async def get_prompt_templates(
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(
        20, ge=1, le=100, description="Number of templates per page"
    ),
):
    """Get all prompt templates with pagination."""
    try:
        result = prompt_manager.get_all_prompt_templates(page, page_size)
        return PromptTemplatesResponse(
            templates=result["templates"], total_count=result["total_count"]
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving prompt templates: {str(e)}"
        )


@app.get("/prompt-templates/active", response_model=PromptTemplate)
async def get_active_prompt_template():
    """Get the currently active prompt template."""
    try:
        print("Getting active prompt template")
        print(db)
        print(prompt_manager)
        print("--------------------------------")
        template = prompt_manager.get_active_prompt_template()
        if not template:
            raise HTTPException(
                status_code=404, detail="No active prompt template found"
            )
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving active prompt template: {str(e)}"
        )


@app.get("/prompt-templates/{template_id}", response_model=PromptTemplate)
async def get_prompt_template(template_id: str):
    """Get a specific prompt template by ID."""
    try:
        template = prompt_manager.get_prompt_template(template_id)
        if not template:
            raise HTTPException(status_code=404, detail="Prompt template not found")
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving prompt template: {str(e)}"
        )


@app.put("/prompt-templates/{template_id}", response_model=PromptTemplate)
async def update_prompt_template(
    template_id: str, request: PromptTemplateUpdateRequest
):
    """Update an existing prompt template."""
    try:
        template = prompt_manager.update_prompt_template(template_id, request)
        if not template:
            raise HTTPException(status_code=404, detail="Prompt template not found")
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error updating prompt template: {str(e)}"
        )


@app.delete("/prompt-templates/{template_id}")
async def delete_prompt_template(template_id: str):
    """Delete a prompt template."""
    try:
        success = prompt_manager.delete_prompt_template(template_id)
        if not success:
            raise HTTPException(status_code=404, detail="Prompt template not found")
        return {"message": "Prompt template deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error deleting prompt template: {str(e)}"
        )


@app.post("/prompt-templates/{template_id}/activate", response_model=PromptTemplate)
async def activate_prompt_template(template_id: str):
    """Activate a prompt template (deactivates all others)."""
    try:
        template = prompt_manager.activate_prompt_template(template_id)
        if not template:
            raise HTTPException(status_code=404, detail="Prompt template not found")
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error activating prompt template: {str(e)}"
        )


@app.post("/prompt-templates/deactivate-all")
async def deactivate_all_prompt_templates():
    """Deactivate all prompt templates."""
    try:
        success = prompt_manager.deactivate_all_templates()
        return {
            "message": f"Successfully deactivated all prompt templates. Modified: {success}"
        }
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error deactivating prompt templates: {str(e)}"
        )


# Document prompt templates (separate collection for document-generation agent)
@app.post("/document-prompt-templates", response_model=PromptTemplate)
async def create_document_prompt_template(request: PromptTemplateRequest):
    """Create a new document-generation prompt template."""
    try:
        template = document_prompt_manager.create_prompt_template(request)
        return template
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error creating document prompt template: {str(e)}"
        )


@app.get("/document-prompt-templates", response_model=PromptTemplatesResponse)
async def get_document_prompt_templates(
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(
        20, ge=1, le=100, description="Number of templates per page"
    ),
):
    """Get all document-generation prompt templates with pagination."""
    try:
        result = document_prompt_manager.get_all_prompt_templates(page, page_size)
        return PromptTemplatesResponse(
            templates=result["templates"], total_count=result["total_count"]
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving document prompt templates: {str(e)}",
        )


@app.get("/document-prompt-templates/active", response_model=PromptTemplate)
async def get_active_document_prompt_template():
    """Get the currently active document-generation prompt template."""
    try:
        template = document_prompt_manager.get_active_prompt_template()
        if not template:
            raise HTTPException(
                status_code=404, detail="No active document prompt template found"
            )
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving active document prompt template: {str(e)}",
        )


@app.get("/document-prompt-templates/{template_id}", response_model=PromptTemplate)
async def get_document_prompt_template(template_id: str):
    """Get a specific document prompt template by ID."""
    try:
        template = document_prompt_manager.get_prompt_template(template_id)
        if not template:
            raise HTTPException(
                status_code=404, detail="Document prompt template not found"
            )
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving document prompt template: {str(e)}",
        )


@app.put("/document-prompt-templates/{template_id}", response_model=PromptTemplate)
async def update_document_prompt_template(
    template_id: str, request: PromptTemplateUpdateRequest
):
    """Update an existing document prompt template."""
    try:
        template = document_prompt_manager.update_prompt_template(template_id, request)
        if not template:
            raise HTTPException(
                status_code=404, detail="Document prompt template not found"
            )
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error updating document prompt template: {str(e)}"
        )


@app.delete("/document-prompt-templates/{template_id}")
async def delete_document_prompt_template(template_id: str):
    """Delete a document prompt template."""
    try:
        success = document_prompt_manager.delete_prompt_template(template_id)
        if not success:
            raise HTTPException(
                status_code=404, detail="Document prompt template not found"
            )
        return {"message": "Document prompt template deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error deleting document prompt template: {str(e)}"
        )


@app.post(
    "/document-prompt-templates/{template_id}/activate", response_model=PromptTemplate
)
async def activate_document_prompt_template(template_id: str):
    """Activate a document prompt template (deactivates all others in this collection)."""
    try:
        template = document_prompt_manager.activate_prompt_template(template_id)
        if not template:
            raise HTTPException(
                status_code=404, detail="Document prompt template not found"
            )
        return template
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error activating document prompt template: {str(e)}",
        )


@app.post("/document-prompt-templates/deactivate-all")
async def deactivate_all_document_prompt_templates():
    """Deactivate all document prompt templates."""
    try:
        success = document_prompt_manager.deactivate_all_templates()
        return {
            "message": f"Successfully deactivated all document prompt templates. Modified: {success}"
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error deactivating document prompt templates: {str(e)}",
        )


# Q&A Management Endpoints


@app.post("/qa-questions", response_model=QAQuestion)
async def create_qa_question(request: QAQuestionRequest):
    """Create a new Q&A question."""
    try:
        question = qa_manager.create_question(request)
        return question
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error creating Q&A question: {str(e)}"
        )


@app.get("/qa-questions", response_model=QAQuestionsResponse)
async def get_qa_questions(
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(
        20, ge=1, le=100, description="Number of questions per page"
    ),
):
    """Get all Q&A questions with pagination."""
    try:
        result = qa_manager.get_all_questions(page, page_size)
        return QAQuestionsResponse(
            questions=result["questions"], total_count=result["total_count"]
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving Q&A questions: {str(e)}"
        )


@app.get("/qa-questions/{question_id}", response_model=QAQuestion)
async def get_qa_question(question_id: str):
    """Get a specific Q&A question by ID."""
    try:
        question = qa_manager.get_question(question_id)
        if not question:
            raise HTTPException(status_code=404, detail="Q&A question not found")
        return question
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving Q&A question: {str(e)}"
        )


@app.put("/qa-questions/{question_id}", response_model=QAQuestion)
async def update_qa_question(question_id: str, request: QAQuestionUpdateRequest):
    """Update an existing Q&A question."""
    try:
        question = qa_manager.update_question(question_id, request)
        if not question:
            raise HTTPException(status_code=404, detail="Q&A question not found")
        return question
    except HTTPException:
        raise

    
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error updating Q&A question: {str(e)}"
        )


@app.delete("/qa-questions/{question_id}")
async def delete_qa_question(question_id: str):
    """Delete a Q&A question."""
    try:
        success = qa_manager.delete_question(question_id)
        if not success:
            raise HTTPException(status_code=404, detail="Q&A question not found")
        return {"message": "Q&A question deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error deleting Q&A question: {str(e)}"
        )


# Q&A Test Execution Endpoints


@app.post("/qa-tests/execute", response_model=QATestExecutionResponse)
async def execute_qa_tests(request: QATestExecutionRequest):
    """Execute Q&A tests against the active prompt template."""
    try:
        result = test_execution_manager.execute_qa_tests(request, llm)
        return result
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error executing Q&A tests: {str(e)}"
        )


@app.get(
    "/prompt-templates/{template_id}/with-results",
    response_model=PromptTemplateWithResults,
)
async def get_prompt_template_with_results(template_id: str):
    """Get a prompt template with its test results and associated questions."""
    try:
        template_data = test_execution_manager.get_template_with_results(template_id)
        if not template_data:
            raise HTTPException(status_code=404, detail="Prompt template not found")
        return PromptTemplateWithResults(**template_data)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving template with results: {str(e)}"
        )


# Dropdown Filter Endpoints for MCL/MAC


@app.post("/sources/{source_id}/dropdowns", response_model=DropdownResponse)
async def get_source_dropdowns(source_id: str, request: DropdownFilterRequest):
    """
    Get hierarchical dropdown data for a source.

    For Michigan Compiled Laws (MCL):
    - No filter: Returns all unique chapters (sorted), empty statutes, empty sections
    - With chapter filter: Returns chapters, relevant statutes for that chapter, empty sections
    - With chapter and statute filters: Returns chapters, statutes, relevant sections (titles)

    For Michigan Administrative Code (MAC):
    - No filter: Returns all unique departments (sorted), empty bureaus, empty rules
    - With department filter: Returns departments, relevant bureaus for that department, empty rules
    - With department and bureau filters: Returns departments, bureaus, relevant rules (titles)

    The response always contains all arrays for both MCL and MAC,
    with empty arrays for unused source type and levels below the current selection.
    """
    try:
        # Validate source_id format
        try:
            source_obj_id = ObjectId(source_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid source ID format")

        # Get the source
        source = db.sources.find_one({"_id": source_obj_id})
        if not source:
            raise HTTPException(status_code=404, detail="Source not found")

        source_name = source.get("name", "Unknown")

        # Use mcl_mac_data collection directly
        collection = mackinac_research_main_collection

        # MCL Chapter Descriptions mapping
        MCL_CHAPTER_DESCRIPTIONS = {
            "1": "CONSTITUTION OF MICHIGAN OF 1963",
            "2": "STATE",
            "3": "FEDERAL AND INTERSTATE RELATIONS",
            "4": "LEGISLATURE",
            "5": "EMERGENCY APPROPRIATIONS",
            "6": "IMPEACHMENTS",
            "8": "STATUTES",
            "10": "GOVERNOR",
            "11": "SECRETARY OF STATE",
            "12": "STATE TREASURER",
            "13": "AUDITOR GENERAL",
            "14": "ATTORNEY GENERAL",
            "15": "PUBLIC OFFICERS AND EMPLOYEES",
            "16": "STATE ADMINISTRATIVE ORGANIZATION",
            "17": "AGRICULTURE",
            "18": "NATURAL RESOURCES AND ENVIRONMENTAL PROTECTION",
            "19": "PUBLIC HEALTH",
            "20": "MENTAL HEALTH",
            "21": "SOCIAL WELFARE",
            "22": "LABOR",
            "23": "STATE POLICE",
            "24": "MILITARY AFFAIRS",
            "25": "ECONOMIC DEVELOPMENT",
            "26": "HUMAN SERVICES",
            "28": "STATE BUILDINGS AND PROPERTY",
            "29": "STATE TRANSPORTATION",
            "30": "FINANCE",
            "32": "HISTORICAL ACTIVITIES",
            "35": "COUNTIES",
            "37": "TOWNSHIPS",
            "39": "CITIES",
            "41": "VILLAGES",
            "42": "COUNTY GOVERNMENT",
            "45": "TOWNSHIPS",
            "46": "PUBLIC UTILITIES",
            "51": "METROPOLITAN GOVERNMENT",
            "52": "URBAN RENEWAL",
            "53": "PLANNING AND ZONING",
            "54": "BUILDING LAWS",
            "55": "HOUSING",
            "56": "TAXATION",
            "57": "TAX INCREMENT FINANCE AUTHORITY",
            "58": "TAXATION",
            "59": "TAXATION",
            "60": "BONDS AND OTHER EVIDENCES OF INDEBTEDNESS",
            "62": "HIGHWAYS, STREETS, BRIDGES, AND CULVERTS",
            "67": "WATERS",
            "69": "SEWAGE DISPOSAL",
            "70": "GARBAGE AND REFUSE DISPOSAL",
            "71": "AIRPORTS",
            "72": "CEMETERIES",
            "73": "PARKS AND PLAYGROUNDS",
            "74": "LIBRARIES",
            "75": "MUSEUMS",
            "76": "FAIRS",
            "78": "MISCELLANEOUS PUBLIC PROPERTY",
            "85": "SOCIAL SECURITY",
            "91": "CHARITIES AND CHARITABLE INSTITUTIONS",
            "92": "HOSPITALS",
            "97": "RECREATION",
            "100": "FIRE PROTECTION",
            "105": "POLICE PROTECTION",
        }

        # Helper function to sort chapters numerically
        def chapter_sort_key(chapter_str):
            try:
                return int(chapter_str)
            except:
                return float("inf")

        # Initialize response arrays for MCL
        chapters_list: List[ChapterItem] = []
        statutes_list: List[StatuteItem] = []
        sections_list: List[SectionItem] = []

        # Initialize response arrays for MAC
        departments_list: List[DepartmentItem] = []
        bureaus_list: List[BureauItem] = []
        rules_list: List[RuleItem] = []

        # Determine source type based on source name
        if "Michigan Compiled Laws" in source_name:
            source_type = "mcl"

            # Always get all chapters
            chapters_pipeline = [
                {
                    "$match": {
                        "source_id": source_obj_id,
                        "chapter": {"$exists": True, "$ne": None},
                    }
                },
                {"$group": {"_id": "$chapter", "count": {"$sum": 1}}},
                {"$project": {"chapter": "$_id", "count": 1, "_id": 0}},
            ]
            chapters_result = list[Any](collection.aggregate(chapters_pipeline))

            # Sort chapters numerically
            chapters_result = sorted(
                chapters_result, key=lambda x: chapter_sort_key(x["chapter"])
            )

            for item in chapters_result:
                ch_num = item["chapter"]
                description = MCL_CHAPTER_DESCRIPTIONS.get(ch_num, "")
                chapters_list.append(
                    ChapterItem(
                        chapter=ch_num,
                        description=(
                            f"Chapter {ch_num} - {description}"
                            if description
                            else f"Chapter {ch_num}"
                        ),
                        count=item["count"],
                    )
                )

            # If chapter is selected, get statutes for that chapter
            if request.chapter:
                statutes_pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "chapter": request.chapter,
                            "act_info.act_document": {"$exists": True, "$ne": None},
                        }
                    },
                    {
                        "$group": {
                            "_id": "$act_info.act_document",
                            "description": {"$first": "$act_info.act_description"},
                            "count": {"$sum": 1},
                        }
                    },
                    {
                        "$project": {
                            "statute": "$_id",
                            "description": 1,
                            "count": 1,
                            "_id": 0,
                        }
                    },
                    {"$sort": {"statute": 1}},
                ]
                statutes_result = list(collection.aggregate(statutes_pipeline))

                for item in statutes_result:
                    statutes_list.append(
                        StatuteItem(
                            statute=item["statute"],
                            description=item.get("description", ""),
                            count=item["count"],
                        )
                    )

                # If statute is also selected, get sections (titles)
                if request.statute:
                    sections_pipeline = [
                        {
                            "$match": {
                                "source_id": source_obj_id,
                                "chapter": request.chapter,
                                "act_info.act_document": request.statute,
                                "title": {"$exists": True, "$ne": None},
                            }
                        },
                        {
                            "$group": {
                                "_id": "$title",
                                "section_number": {"$first": "$section_number"},
                            }
                        },
                        {"$project": {"title": "$_id", "section_number": 1, "_id": 0}},
                        {"$sort": {"section_number": 1}},
                    ]
                    sections_result = list(collection.aggregate(sections_pipeline))

                    # Sort sections numerically
                    def section_sort_key(section_str):
                        try:
                            if section_str and "." in section_str:
                                parts = section_str.split(".")
                                return (
                                    float(parts[0]) * 10000 + float(parts[1])
                                    if len(parts) > 1
                                    else float(parts[0]) * 10000
                                )
                            elif section_str:
                                return float(section_str) * 10000
                            return float("inf")
                        except:
                            return float("inf")

                    sections_result = sorted(
                        sections_result,
                        key=lambda x: section_sort_key(x.get("section_number", "")),
                    )

                    for item in sections_result:
                        sections_list.append(
                            SectionItem(
                                title=item["title"],
                                section_number=item.get("section_number", ""),
                            )
                        )

        elif "Michigan Administrative Code" in source_name:
            source_type = "mac"

            # Always get all departments
            departments_pipeline = [
                {
                    "$match": {
                        "source_id": source_obj_id,
                        "department": {"$exists": True, "$ne": None},
                    }
                },
                {"$group": {"_id": "$department", "count": {"$sum": 1}}},
                {"$project": {"department": "$_id", "count": 1, "_id": 0}},
                {"$sort": {"department": 1}},
            ]
            departments_result = list(collection.aggregate(departments_pipeline))

            for item in departments_result:
                departments_list.append(
                    DepartmentItem(department=item["department"], count=item["count"])
                )

            # If department is selected, get bureaus for that department
            if request.department:
                bureaus_pipeline = [
                    {
                        "$match": {
                            "source_id": source_obj_id,
                            "department": request.department,
                            "bureau": {"$exists": True, "$ne": None},
                        }
                    },
                    {"$group": {"_id": "$bureau", "count": {"$sum": 1}}},
                    {"$project": {"bureau": "$_id", "count": 1, "_id": 0}},
                    {"$sort": {"bureau": 1}},
                ]
                bureaus_result = list(collection.aggregate(bureaus_pipeline))

                for item in bureaus_result:
                    bureaus_list.append(
                        BureauItem(bureau=item["bureau"], count=item["count"])
                    )

                # If bureau is also selected, get rules (titles)
                if request.bureau:
                    rules_pipeline = [
                        {
                            "$match": {
                                "source_id": source_obj_id,
                                "department": request.department,
                                "bureau": request.bureau,
                                "title": {"$exists": True, "$ne": None},
                            }
                        },
                        {
                            "$group": {
                                "_id": "$title",
                                "start": {"$first": "$start"},
                                "end": {"$first": "$end"},
                            }
                        },
                        {"$project": {"title": "$_id", "start": 1, "end": 1, "_id": 0}},
                        {"$sort": {"start": 1}},
                    ]
                    rules_result = list(collection.aggregate(rules_pipeline))

                    for item in rules_result:
                        rules_list.append(
                            RuleItem(
                                title=item["title"],
                                start=item.get("start"),
                                end=item.get("end"),
                            )
                        )
        else:
            source_type = "unknown"

        return DropdownResponse(
            source_id=source_id,
            source_name=source_name,
            source_type=source_type,
            # MCL fields
            chapters=chapters_list,
            statutes=statutes_list,
            sections=sections_list,
            # MAC fields
            departments=departments_list,
            bureaus=bureaus_list,
            rules=rules_list,
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error retrieving dropdown data: {str(e)}"
        )


@app.post("/projects/{project_id}/files/process")
async def process_project_file(project_id: str, request: ProcessFileRequest):
    """
    Backend endpoint to process an uploaded file: download, extract text, clean with AI, and store.
    """
    print(f"🚀 Processing file: {request.storage_path} for project: {project_id}")
    try:
        # 1. Process the file via AI
        cleaned_text = file_processor.process_file(
            bucket_name="project-files",
            storage_path=request.storage_path,
            file_type=request.file_type,
        )

        print(
            f"✅ AI processing result for {request.storage_path}: {'Success' if cleaned_text else 'Failed'}"
        )

        if not cleaned_text:
            raise HTTPException(
                status_code=500, detail="Failed to extract or clean text from file"
            )

        # 2. Update the database record
        update_res = (
            file_processor.supabase.from_("project_files")
            .update({"ai_text": cleaned_text})
            .eq("project_id", project_id)
            .eq("storage_path", request.storage_path)
            .execute()
        )

        print(
            f"✅ Database update status for {request.storage_path}: {'Success' if update_res.data else 'Not Found'}"
        )

        if not update_res.data:
            raise HTTPException(status_code=404, detail="Project file record not found")

        return {
            "status": "success",
            "message": "AI text generated and stored successfully",
        }

    except Exception as e:
        logger.error(f"Error in process_project_file: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


# ============================================
# Document Generation Endpoints
# ============================================


@app.post("/projects/documents/{document_id}/chat", response_model=DocumentChatResponse)
async def chat_document_content(
    document_id: str,
    request: DocumentChatRequest,
):
    """
    Chat endpoint for document question collection.

    The conversation is persisted in MongoDB (document_chats collection),
    keyed by document_id.  No session IDs are needed.

    Flow:
    1. Validate the document exists and resolve project_id.
    2. Get or create the MongoDB chat record for this document.
    3. If summary was already generated, return early.
    4. Resolve agent instructions (request → active template → default).
    5. Append the user message (if any) to the conversation.
    6. Ask the AI to continue the Q&A based on conversation history.
    7. If all questions are answered, generate a summary and persist it.
    8. Append the AI response and return.
    """
    logger.info(f"📝 Document chat request for document {document_id}")

    if document_generator is None:
        raise HTTPException(
            status_code=503, detail="Document generation service is not available."
        )

    try:
        # --- 1. Validate document -------------------------------------------------
        try:
            document = document_generator.get_document(document_id)
        except DocumentNotFoundError as e:
            raise HTTPException(status_code=404, detail=str(e))

        project_id = document.get("project_id")
        if not project_id:
            raise HTTPException(
                status_code=400, detail="Document not associated with a project"
            )

        # --- 2. Get or create persistent chat record ------------------------------
        chat = get_or_create_document_chat(document_id, project_id)
        conversation: list = chat.get("conversation", [])
        summary_generated: bool = chat.get("summary_generated", False)
        summary: str | None = chat.get("summary")

        # --- 3. If summary already exists, short-circuit --------------------------
        if summary_generated:
            msg = (
                "I have all the information needed. The summary is ready. "
                "You can generate your document using the 'Generate Document' button above."
            )
            return DocumentChatResponse(
                document_id=document_id,
                project_id=project_id,
                message=msg,
                summary_generated=True,
                summary=summary,
                timestamp=datetime.now(timezone.utc),
            )

        # --- 4. Resolve agent instructions ----------------------------------------
        agent_instructions = _resolve_chat_agent_instructions(request)

        # --- 5. Append user message -----------------------------------------------
        user_msg = (request.user_message or "").strip()
        if user_msg:
            add_message_to_document_chat(document_id, "user", user_msg)
            conversation.append({"role": "user", "content": user_msg})

        # --- 6. Build conversation text & project context -------------------------
        conversation_text = (
            "\n".join(f"{m['role'].title()}: {m['content']}" for m in conversation)
            if conversation
            else "No previous conversation."
        )

        context = document_generator.get_project_context(project_id)
        context_text = document_generator._build_context_text(context)

        # --- 7. Ask the AI --------------------------------------------------------
        question_collector = dspy.Predict(DocumentQuestionCollector)
        with dspy.context(lm=llm):
            result = question_collector(
                agent_instructions=agent_instructions,
                conversation_history=conversation_text,
                project_context=context_text[:5000],
                user_message=user_msg,
            )

        ai_response = result.response

        # Normalise the boolean coming from dspy
        all_answered = result.all_questions_answered
        if isinstance(all_answered, str):
            all_answered = all_answered.lower().strip() in (
                "true",
                "1",
                "yes",
                "all answered",
            )
        else:
            all_answered = bool(all_answered)

        # --- 8. If all questions answered → generate summary ----------------------
        if all_answered:
            logger.info("🎯 All questions answered – generating summary …")
            qa_text = (
                result.collected_answers_summary.strip()
                if result.collected_answers_summary
                and result.collected_answers_summary.strip()
                else conversation_text
            )

            summary_prompt = (
                "Based on the following questions and answers collected from the user, "
                "along with the project context, generate a comprehensive summary that "
                "will be used to generate a document.\n\n"
                f"QUESTIONS AND ANSWERS COLLECTED:\n{qa_text}\n\n"
                f"PROJECT CONTEXT:\n{context_text[:8000]}\n\n"
                "Generate a detailed, well-structured summary that:\n"
                "1. Captures all key information from the Q&A session\n"
                "2. Incorporates relevant context from the project files, highlights, and notes\n"
                "3. Provides a clear foundation for document generation\n"
                "4. Is organized and easy to understand\n\n"
                "The summary should be comprehensive enough to generate a complete document "
                "without needing to refer back to the original Q&A."
            )

            from openai import OpenAI

            openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

            try:
                oai_resp = openai_client.chat.completions.create(
                    model="gpt-4o",
                    messages=[
                        {
                            "role": "system",
                            "content": (
                                "You are a professional document preparation assistant. "
                                "Create comprehensive summaries from Q&A sessions and "
                                "project context for professional document generation."
                            ),
                        },
                        {"role": "user", "content": summary_prompt},
                    ],
                    temperature=0.7,
                    max_tokens=2000,
                )
                summary = oai_resp.choices[0].message.content.strip()
                set_document_chat_summary(document_id, summary)
                summary_generated = True

                ai_response = (
                    "Perfect! I've collected all the information needed. "
                    "The summary has been generated and you can now create your "
                    "document using the 'Generate Document' button above."
                )
                logger.info("✅ Summary generated and saved to MongoDB")
            except Exception as e:
                logger.error(f"❌ Error generating summary: {e}")
                ai_response = (
                    "I've collected all your answers, but encountered an error "
                    f"generating the summary. Please try again. Error: {e}"
                )

        # --- 9. Persist AI response -----------------------------------------------
        add_message_to_document_chat(document_id, "assistant", ai_response)

        # --- 10. Return -----------------------------------------------------------
        return DocumentChatResponse(
            document_id=document_id,
            project_id=project_id,
            message=ai_response,
            summary_generated=summary_generated,
            summary=summary if summary_generated else None,
            timestamp=datetime.now(timezone.utc),
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error in document chat: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(
            status_code=500, detail=f"Error processing document chat: {str(e)}"
        )


# ---------------------------------------------------------------------------
# Helper: resolve agent instructions for the chat endpoint
# ---------------------------------------------------------------------------
def _resolve_chat_agent_instructions(request: DocumentChatRequest) -> str:
    """Return agent instructions from request, active template, or fallback."""
    if request.agent_instructions and request.agent_instructions.strip():
        return request.agent_instructions.strip()

    if request.agent_id:
        try:
            agent = agents_collection.find_one({"_id": ObjectId(request.agent_id)})
            if agent and agent.get("instructions"):
                return agent["instructions"]
        except Exception:
            pass

    doc_template = document_prompt_manager.get_active_prompt_template()
    if doc_template and doc_template.instructions:
        return doc_template.instructions

    return (
        "You are a helpful assistant collecting information from users. "
        "Ask questions one at a time and wait for answers."
    )


@app.get("/projects/documents/{document_id}/chat")
async def get_document_chat(document_id: str):
    """Return the current chat state (conversation + summary) for a document."""
    chat = document_chats_collection.find_one({"document_id": document_id})
    if not chat:
        return {
            "document_id": document_id,
            "conversation": [],
            "summary_generated": False,
            "summary": None,
        }
    return {
        "document_id": chat["document_id"],
        "project_id": chat.get("project_id"),
        "conversation": chat.get("conversation", []),
        "summary_generated": chat.get("summary_generated", False),
        "summary": chat.get("summary"),
    }


@app.delete("/projects/documents/{document_id}/chat")
async def delete_document_chat(document_id: str):
    """Reset (clear) the chat session for a document so the user can start over."""
    chat = document_chats_collection.find_one({"document_id": document_id})
    if chat:
        reset_document_chat(document_id)
        logger.info(f"🔄 Document chat reset for {document_id}")
    return {"status": "ok", "document_id": document_id}


@app.post(
    "/projects/documents/{document_id}/generate",
    response_model=DocumentGenerateResponse,
)
async def generate_document_content(document_id: str, request: DocumentGenerateRequest):
    """
    Generate or update document content using AI.

    This endpoint:
    1. Fetches the document and its associated project
    2. Gathers project context (files with AI text, highlights, notes)
    3. Fetches document generation agent instructions (or uses default)
    4. Generates content based on user message and context
    5. Saves the generated content to the document

    If the document already has content, this is treated as an update/modification request.

    Args:
        document_id: UUID of the document to generate/update
        request: DocumentGenerateRequest with user_message and optional agent_id

    Returns:
        DocumentGenerateResponse with generated content and metadata
    """
    logger.info("=" * 60)
    logger.info("🚀 DOCUMENT GENERATION REQUEST STARTED")
    logger.info("=" * 60)
    logger.info(f"📄 Document ID: {document_id}")
    logger.info(
        f"💬 User Message: {request.user_message[:100]}{'...' if len(request.user_message) > 100 else ''}"
    )
    logger.info(f"🤖 Agent ID: {request.agent_id or 'default'}")

    if document_generator is None:
        logger.error("❌ Document generation service is not available")
        raise HTTPException(
            status_code=503,
            detail="Document generation service is not available. Check server configuration.",
        )

    try:
        # Step 1: Validate document exists and get project_id
        logger.info("-" * 40)
        logger.info("📋 STEP 1: Fetching document from Supabase...")
        try:
            document = document_generator.get_document(document_id)
            logger.info(f"✅ Document found: {document.get('title', 'Untitled')}")
        except DocumentNotFoundError as e:
            logger.warning(f"❌ Document not found: {document_id}")
            raise HTTPException(status_code=404, detail=str(e))

        project_id = document.get("project_id")
        if not project_id:
            logger.error("❌ Document is not associated with a project")
            raise HTTPException(
                status_code=400, detail="Document is not associated with a project"
            )

        # Step 2: Check if this is an update (document has existing content)
        existing_content = document.get("content", "")
        is_update = bool(existing_content and existing_content.strip())

        logger.info(f"📁 Project ID: {project_id}")
        logger.info(f"📝 Is Update: {is_update}")
        logger.info(f"📊 Existing content length: {len(existing_content)} chars")

        # Step 2.5: Get summary – from request override or MongoDB chat record
        summary = request.summary
        if not summary:
            chat = document_chats_collection.find_one({"document_id": document_id})
            if chat and chat.get("summary_generated"):
                summary = chat.get("summary")
                logger.info(
                    f"✅ Retrieved summary from MongoDB chat for document {document_id}"
                )
        if summary:
            logger.info(f"📋 Summary available: {len(summary)} chars")

        # Step 3: Fetch project context
        logger.info("-" * 40)
        logger.info("📚 STEP 2: Fetching project context...")
        context = document_generator.get_project_context(project_id)

        files_count = len(context["files"])
        linked_count = len(context.get("linked_documents", []))
        links_count = len(context.get("links", []))
        highlights_count = len(context["highlights"])
        notes_count = len(context["notes"])

        logger.info(f"   📁 Files (PDF/Doc/Code): {files_count}")
        for f in context["files"]:
            logger.info(f"      - {f['name']} ({len(f.get('ai_text', ''))} chars)")

        logger.info(f"   ⚖️ Linked documents (Law): {linked_count}")
        for ld in (context.get("linked_documents") or [])[:3]:
            logger.info(f"      - {ld.get('title', '')} ({ld.get('source_type', '')})")
        if linked_count > 3:
            logger.info(f"      ... and {linked_count - 3} more")

        logger.info(f"   🔗 Links: {links_count}")
        for ln in (context.get("links") or [])[:3]:
            logger.info(f"      - {ln.get('title', '')} ({ln.get('url', '')[:50]}...)")
        if links_count > 3:
            logger.info(f"      ... and {links_count - 3} more")

        logger.info(f"   🖍️ Highlights: {highlights_count}")
        for h in context["highlights"][:3]:  # Show first 3
            logger.info(f"      - {h['text'][:50]}...")
        if highlights_count > 3:
            logger.info(f"      ... and {highlights_count - 3} more")

        logger.info(f"   📝 Notes: {notes_count}")
        for n in context["notes"][:3]:  # Show first 3
            logger.info(f"      - {n['title']}")
        if notes_count > 3:
            logger.info(f"      ... and {notes_count - 3} more")

        context_text = document_generator._build_context_text(context)
        logger.info(f"   📄 Total context text: {len(context_text)} chars")

        # Step 4: Resolve agent instructions
        # IMPORTANT: When the document already has content (modification) or a summary
        # is provided, use document generation instructions — NOT the Q&A template.
        logger.info("-" * 40)
        logger.info("🤖 STEP 3: Resolving agent instructions...")

        if summary or is_update:
            # Modification or summary-based generation: use explicit request
            # instructions or fall back to default generation instructions.
            # Never use the Q&A template here.
            if request.agent_instructions and request.agent_instructions.strip():
                agent_instructions = request.agent_instructions.strip()
                logger.info("📋 Using agent_instructions from request (modification)")
            else:
                agent_instructions = document_generator.DEFAULT_AGENT_INSTRUCTIONS
                logger.info(
                    "📋 Using default document generation instructions (modification/summary)"
                )
        else:
            # Standard flow: resolve from request, template, MongoDB, or default
            resolved_override = None
            if request.agent_instructions and request.agent_instructions.strip():
                resolved_override = request.agent_instructions.strip()
                logger.info("   Using agent_instructions from request body")
            else:
                doc_template = document_prompt_manager.get_active_prompt_template()
                if doc_template and doc_template.instructions:
                    resolved_override = doc_template.instructions.strip()
                    logger.info(
                        f"   Using active document prompt template: {doc_template.name}"
                    )
                if resolved_override is None:
                    try:
                        effective_id = request.agent_id or DOCUMENT_GENERATION_AGENT_ID
                        agent = agents_collection.find_one(
                            {"_id": ObjectId(effective_id)}
                        )
                        if agent and agent.get("instructions"):
                            resolved_override = agent["instructions"]
                            logger.info(
                                f"   Using agent instructions from MongoDB ({effective_id})"
                            )
                    except Exception:
                        pass
            agent_instructions = document_generator.get_agent_instructions(
                request.agent_id or DOCUMENT_GENERATION_AGENT_ID,
                agent_instructions_override=resolved_override,
            )
            logger.info(
                f"✅ Agent instructions loaded: {len(agent_instructions)} chars"
            )

        # Step 5: Build prompt and generate content
        logger.info("-" * 40)
        logger.info("🔨 STEP 4: Building prompt...")

        # If summary is provided, use it as the primary input
        if summary:
            # Build prompt with summary as the main input
            user_message_for_prompt = f"""Generate a comprehensive, well-structured document based on the following summary and project context.

SUMMARY OF USER REQUIREMENTS:
{summary}

PROJECT CONTEXT:
{context_text[:5000]}

Please generate a complete, professional document that:
1. Incorporates all the information from the summary above
2. Uses relevant context from the project files, highlights, and notes
3. Follows the requirements specified in the summary (tone, length, objective, recipient name, etc.)
4. Is well-structured and ready for use
5. Does NOT include any questions or templates - generate the actual document content

Generate the actual document content in Markdown format, not a template or list of questions."""
            logger.info("📋 Using summary-based prompt")
        else:
            # Standard flow without summary
            user_message_for_prompt = request.user_message
            logger.info("📝 Using standard user message prompt")

        messages = document_generator._build_prompt(
            agent_instructions=agent_instructions,
            context_text=context_text,
            user_message=user_message_for_prompt,
            existing_content=existing_content if is_update else None,
        )

        total_prompt_chars = sum(len(m["content"]) for m in messages)
        logger.info(
            f"✅ Prompt built: {len(messages)} messages, {total_prompt_chars} total chars"
        )

        # Step 6: Generate content with OpenAI
        logger.info("-" * 40)
        logger.info("🧠 STEP 5: Calling OpenAI GPT-4o...")
        try:
            import time

            start_time = time.time()

            response = document_generator.openai.chat.completions.create(
                model="gpt-4o", messages=messages, temperature=0.7, max_tokens=8000
            )

            elapsed_time = time.time() - start_time
            generated_content = response.choices[0].message.content
            generated_content = generated_content.replace("\x00", "")  # Sanitize

            logger.info(f"✅ Content generated in {elapsed_time:.2f}s")
            logger.info(f"   📊 Generated: {len(generated_content)} chars")
            logger.info(f"   📊 Word count: {len(generated_content.split())}")
            logger.info(f"   🎯 Finish reason: {response.choices[0].finish_reason}")
            logger.info(
                f"   💰 Tokens used: {response.usage.total_tokens if response.usage else 'N/A'}"
            )

        except Exception as e:
            logger.error(f"❌ OpenAI API error: {e}")
            raise HTTPException(
                status_code=500, detail=f"Failed to generate content: {str(e)}"
            )

        # Step 7: Save content to document
        logger.info("-" * 40)
        logger.info("💾 STEP 6: Saving content to Supabase...")
        try:
            updated_doc = document_generator.save_document_content(
                document_id=document_id, content=generated_content
            )
            logger.info(f"✅ Document saved successfully")
            logger.info(f"   📊 Word count: {updated_doc.get('word_count', 0)}")
            logger.info(f"   📊 Status: {updated_doc.get('status', 'unknown')}")
        except DocumentGenerationError as e:
            logger.error(f"❌ Failed to save document: {e}")
            raise HTTPException(
                status_code=500, detail=f"Failed to save document: {str(e)}"
            )

        # Messages are saved by the frontend directly to Supabase (project_document_messages)

        logger.info("=" * 60)
        logger.info("🎉 DOCUMENT GENERATION COMPLETED SUCCESSFULLY")
        logger.info("=" * 60)

        return DocumentGenerateResponse(
            document_id=updated_doc["id"],
            project_id=updated_doc["project_id"],
            content=generated_content,
            title=updated_doc["title"],
            status=updated_doc["status"],
            word_count=updated_doc["word_count"],
            is_update=is_update,
            timestamp=datetime.now(timezone.utc),
        )

    except HTTPException:
        raise
    except DocumentNotFoundError as e:
        logger.error(f"❌ Document not found error: {e}")
        raise HTTPException(status_code=404, detail=str(e))
    except DocumentGenerationError as e:
        logger.error(f"❌ Document generation error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        logger.error(f"❌ Unexpected error in document generation: {e}")
        logger.exception("Full traceback:")
        raise HTTPException(
            status_code=500, detail=f"An unexpected error occurred: {str(e)}"
        )


@app.post("/projects/documents/{document_id}/generate/stream")
async def stream_document_content(document_id: str, request: DocumentGenerateRequest):
    """
    Stream document content from AI (no save). Response is quick; use the
    separate save endpoint after stream completes to persist.

    Returns: Server-Sent Events (SSE) with data: {"content": "chunk"} per token.
    Final event: data: {"done": true}
    """
    import json as _json

    if document_generator is None:
        raise HTTPException(
            status_code=503, detail="Document generation service is not available."
        )

    def event_generator():
        try:
            logger.info(f"📡 Stream started for document {document_id}")

            # Check if document already has content (modification vs new generation).
            # If it's a modification, always use document-generation instructions,
            # NOT the Q&A template which is meant for question collection only.
            doc = document_generator.get_document(document_id)
            existing = (doc.get("content") or "").strip()

            if existing:
                # Modification: use explicit request instructions or default generation instructions
                if request.agent_instructions and request.agent_instructions.strip():
                    resolved_instructions = request.agent_instructions.strip()
                else:
                    resolved_instructions = (
                        document_generator.DEFAULT_AGENT_INSTRUCTIONS
                    )
                logger.info(
                    "📝 Document has content — using generation instructions for modification"
                )
            else:
                # New generation: resolve normally (request → active template → agent → default)
                if request.agent_instructions and request.agent_instructions.strip():
                    resolved_instructions = request.agent_instructions.strip()
                else:
                    doc_template = document_prompt_manager.get_active_prompt_template()
                    if doc_template and doc_template.instructions:
                        resolved_instructions = doc_template.instructions.strip()
                        logger.info(
                            f"Using active document prompt template: {doc_template.name}"
                        )
                    else:
                        effective_id = request.agent_id or DOCUMENT_GENERATION_AGENT_ID
                        try:
                            agent = agents_collection.find_one(
                                {"_id": ObjectId(effective_id)}
                            )
                            if agent and agent.get("instructions"):
                                resolved_instructions = agent["instructions"]
                                logger.info(
                                    f"Using agent instructions from MongoDB for {effective_id}"
                                )
                            else:
                                resolved_instructions = None
                        except Exception:
                            resolved_instructions = None

            for chunk in document_generator.stream_content(
                document_id=document_id,
                user_message=request.user_message,
                agent_id=request.agent_id or DOCUMENT_GENERATION_AGENT_ID,
                agent_instructions=resolved_instructions,
            ):
                yield f"data: {_json.dumps({'content': chunk})}\n\n"
            yield f"data: {_json.dumps({'done': True})}\n\n"
            logger.info(f"📡 Stream completed for document {document_id}")
        except DocumentNotFoundError as e:
            yield f"data: {_json.dumps({'error': str(e)})}\n\n"
        except DocumentGenerationError as e:
            yield f"data: {_json.dumps({'error': str(e)})}\n\n"
        except Exception as e:
            logger.exception("Stream error")
            yield f"data: {_json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/projects/documents/{document_id}/generate/save")
async def save_document_after_stream(document_id: str, request: DocumentSaveRequest):
    """
    Save document content only. Call this after the stream endpoint completes.
    Messages are saved by the frontend directly to Supabase (project_document_messages).
    """
    if document_generator is None:
        raise HTTPException(
            status_code=503, detail="Document generation service is not available."
        )
    try:
        document_generator.save_document_content(
            document_id=document_id, content=request.content
        )
        logger.info(f"💾 Saved document {document_id} via save endpoint")
        return {"status": "ok", "document_id": document_id}
    except DocumentNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except DocumentGenerationError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        logger.error(f"Error in save endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/projects/documents/{document_id}/messages")
async def get_document_messages(document_id: str):
    """
    Get the message history for a document.

    Returns all user messages and AI responses for the document,
    ordered chronologically.

    Args:
        document_id: UUID of the document

    Returns:
        List of messages with role, content, and timestamp
    """
    if document_generator is None:
        raise HTTPException(
            status_code=503, detail="Document generation service is not available."
        )

    try:
        # Verify document exists
        try:
            document = document_generator.get_document(document_id)
        except DocumentNotFoundError as e:
            raise HTTPException(status_code=404, detail=str(e))

        # Get messages
        messages = document_generator.get_document_messages(document_id)

        return {
            "document_id": document_id,
            "project_id": document.get("project_id"),
            "title": document.get("title"),
            "messages": [
                {
                    "id": msg.get("id"),
                    "role": msg.get("role"),
                    "content": msg.get("content"),
                    "created_at": msg.get("created_at"),
                }
                for msg in messages
            ],
            "message_count": len(messages),
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching document messages: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to fetch document messages: {str(e)}"
        )


@app.get("/projects/documents/{document_id}/context")
async def get_document_project_context(document_id: str):
    """
    Get the project context for a document (files, highlights, notes).

    Useful for debugging or previewing what context will be used for generation.

    Args:
        document_id: UUID of the document

    Returns:
        Project context data including files, highlights, and notes
    """
    if document_generator is None:
        raise HTTPException(
            status_code=503, detail="Document generation service is not available."
        )

    try:
        # Get document to find project_id
        try:
            document = document_generator.get_document(document_id)
        except DocumentNotFoundError as e:
            raise HTTPException(status_code=404, detail=str(e))

        project_id = document.get("project_id")
        if not project_id:
            raise HTTPException(
                status_code=400, detail="Document is not associated with a project"
            )

        # Fetch context
        context = document_generator.get_project_context(project_id)

        return {
            "document_id": document_id,
            "project_id": project_id,
            "context": {
                "files_count": len(context["files"]),
                "linked_documents_count": len(context.get("linked_documents", [])),
                "links_count": len(context.get("links", [])),
                "highlights_count": len(context["highlights"]),
                "notes_count": len(context["notes"]),
                "files": [
                    {
                        "id": f["id"],
                        "name": f["name"],
                        "type": f["type"],
                        "ai_text_preview": (
                            f["ai_text"][:200] + "..."
                            if len(f.get("ai_text", "")) > 200
                            else f.get("ai_text", "")
                        ),
                    }
                    for f in context["files"]
                ],
                "linked_documents": [
                    {
                        "id": ld["id"],
                        "title": ld.get("title", ""),
                        "source_type": ld.get("source_type", ""),
                        "section_number": ld.get("section_number", ""),
                        "description_preview": (ld.get("description", "") or "")[:200]
                        + ("..." if len(ld.get("description", "")) > 200 else ""),
                    }
                    for ld in context.get("linked_documents", [])
                ],
                "links": [
                    {
                        "id": ln["id"],
                        "title": ln.get("title", ""),
                        "url": ln.get("url", ""),
                        "archive_title": ln.get("archive_title"),
                        "archive_description_preview": (
                            (ln.get("archive_description", "") or "")[:200]
                            + (
                                "..."
                                if len(ln.get("archive_description", "")) > 200
                                else ""
                            )
                            if ln.get("archive_description")
                            else None
                        ),
                    }
                    for ln in context.get("links", [])
                ],
                "highlights": context["highlights"],
                "notes": [
                    {
                        "id": n["id"],
                        "title": n["title"],
                        "content_preview": (
                            n["content"][:200] + "..."
                            if len(n.get("content", "")) > 200
                            else n.get("content", "")
                        ),
                    }
                    for n in context["notes"]
                ],
            },
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching document context: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to fetch document context: {str(e)}"
        )


@app.get("/projects/documents/{document_id}/export/pdf")
async def export_document_to_pdf(document_id: str):
    """
    Export a document to PDF format.

    Args:
        document_id: UUID of the document to export

    Returns:
        PDF file as a downloadable response
    """
    if document_generator is None:
        raise HTTPException(
            status_code=503, detail="Document generation service is not available."
        )

    logger.info(f"📄 PDF export request for document: {document_id}")

    try:
        # Get document for filename
        try:
            document = document_generator.get_document(document_id)
        except DocumentNotFoundError as e:
            raise HTTPException(status_code=404, detail=str(e))

        title = document.get("title", "document")
        content = document.get("content", "")

        if not content or not content.strip():
            raise HTTPException(
                status_code=400,
                detail="Cannot export empty document. Generate content first.",
            )

        # Generate PDF
        try:
            pdf_bytes = document_generator.export_to_pdf(document_id)
        except DocumentGenerationError as e:
            logger.error(f"PDF generation failed: {e}")
            raise HTTPException(status_code=500, detail=str(e))

        # Create safe filename
        safe_title = "".join(
            c for c in title if c.isalnum() or c in (" ", "-", "_")
        ).strip()
        safe_title = safe_title[:50] if len(safe_title) > 50 else safe_title
        filename = f"{safe_title or 'document'}.pdf"

        logger.info(f"✅ PDF generated for document {document_id}: {filename}")

        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error exporting document to PDF: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to export document: {str(e)}"
        )


@app.post("/projects/documents/{document_id}/export/pdf")
async def export_document_to_pdf_post(
    document_id: str, request: DocumentExportRequest = None
):
    """
    Export a document to PDF format (POST version for consistency).

    Args:
        document_id: UUID of the document to export
        request: Optional export request with format specification

    Returns:
        PDF file as a downloadable response
    """
    # Delegate to GET version
    return await export_document_to_pdf(document_id)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
