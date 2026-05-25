from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from pydantic import BaseModel

from backend.tasks import models as task_models

TaskType = task_models.TaskType
TaskStatus = task_models.TaskStatus
TaskOutcomeStatus = task_models.TaskOutcomeStatus
TaskRecurrence = task_models.TaskRecurrence
TaskRecord = task_models.TaskRecord
TaskRunRecord = task_models.TaskRunRecord
TaskOutcomeRecord = task_models.TaskOutcomeRecord
AssistantSessionRecord = task_models.AssistantSessionRecord
TaskCreateRequest = task_models.TaskCreateRequest
TaskUpdateRequest = task_models.TaskUpdateRequest
TaskListResponse = task_models.TaskListResponse
TaskRunListResponse = task_models.TaskRunListResponse
TaskOutcomeListResponse = task_models.TaskOutcomeListResponse


class ChatRequest(BaseModel):
    user_id: str
    query: str
    conversation_id: Optional[str] = None
    source_id: Optional[str] = None
    files: Optional[List[str]] = None  # List of file paths for uploaded files
    web_search: Optional[bool] = False  # Enable web search



class ChatResponse(BaseModel):
    conversation_id: str
    response: str
    sources: List[Dict[str, Any]]
    timestamp: datetime


class ConversationMessage(BaseModel):
    role: str  # "user" or "assistant"
    content: str
    timestamp: datetime
    sources: Optional[List[Dict[str, Any]]] = None
    source_id: Optional[str] = None
    doc_id: Optional[str] = None
    retrieved_context: Optional[str] = None  # Store the retrieved context for this message
    file_context: Optional[str] = None  # Store uploaded file context for this message


class ShareConversationResponse(BaseModel):
    conversation_id: str
    user_id: str
    is_shared: bool
    shared_at: Optional[datetime] = None


class Source(BaseModel):
    id: str
    name: str
    url: Optional[str] = None
    description: Optional[str] = None


class SourcesResponse(BaseModel):
    sources: List[Source]


class Document(BaseModel):
    id: str
    content: Dict[str, Any]


class DocumentsResponse(BaseModel):
    documents: List[Document]
    total_count: int
    page: int
    page_size: int
    total_pages: int


class DocumentSummaryResponse(BaseModel):
    document_id: str
    source_id: str
    summary: str
    timestamp: datetime


class Agent(BaseModel):
    id: Optional[str] = None
    user_id: str
    source_id: Optional[str] = None  # Optional - not needed for document generation agents
    name: str
    instructions: str
    description: str
    date_created: Optional[datetime] = None
    date_updated: Optional[datetime] = None


class AgentRequest(BaseModel):
    user_id: str
    source_id: Optional[str] = None 
    name: str
    instructions: str
    description: str


class AgentUpdateRequest(BaseModel):
    name: Optional[str] = None
    instructions: Optional[str] = None
    description: Optional[str] = None


class AgentsResponse(BaseModel):
    agents: List[Agent]


class AgentChatRequest(BaseModel):
    user_id: str
    query: str
    agent_id: str
    conversation_id: Optional[str] = None
    web_search: Optional[bool] = False



class AgentChatResponse(BaseModel):
    conversation_id: str
    response: str
    agent_name: str
    sources: List[Dict[str, Any]]
    timestamp: datetime


class AgentConversationSummary(BaseModel):
    conversation_id: str
    last_updated: Optional[datetime] = None
    last_message_preview: str
    agent_name: str


class AgentConversationsResponse(BaseModel):
    agent_id: str
    agent_name: str
    user_id: str
    conversations: List[AgentConversationSummary]
    total_count: int


class FeedChatRequest(BaseModel):
    user_id: str
    query: str
    source_id: str
    doc_id: str
    conversation_id: Optional[str] = None


class FeedChatResponse(BaseModel):
    conversation_id: str
    response: str
    document_id: str
    source_id: str
    agent_name: Optional[str] = None
    timestamp: datetime


class CommentaryAgent(BaseModel):
    id: Optional[str] = None
    name: str
    description: str
    instructions: str
    source_id: Optional[str] = None  # Optional source_id to tie agent to specific source
    date_created: Optional[datetime] = None
    date_updated: Optional[datetime] = None


class CommentaryAgentRequest(BaseModel):
    name: str
    description: str
    instructions: str
    source_id: Optional[str] = None  # Optional source_id to tie agent to specific source


class CommentaryAgentUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    instructions: Optional[str] = None
    source_id: Optional[str] = None  # Allow updating source_id


class CommentaryAgentsResponse(BaseModel):
    agents: List[CommentaryAgent]
    total_count: Optional[int] = None


class CommentaryResult(BaseModel):
    agent_name: str
    commentary: str


class DocumentCommentaryRequest(BaseModel):
    source_id: str
    doc_id: str


class DocumentCommentaryResponse(BaseModel):
    document_id: str
    source_id: str
    commentaries: List[CommentaryResult]
    timestamp: datetime
    cached: Optional[bool] = False


class CommentaryCache(BaseModel):
    id: Optional[str] = None
    document_id: str
    source_id: str
    commentaries: List[CommentaryResult]
    agent_ids_hash: str  # Hash of all agent IDs used to generate commentary
    date_created: Optional[datetime] = None
    date_accessed: Optional[datetime] = None


class CommentaryCacheResponse(BaseModel):
    caches: List[CommentaryCache]
    total_count: int


class ChatStreamResponse(BaseModel):
    """Response model for streaming chat - used for non-streaming parts like metadata"""
    conversation_id: str
    sources: List[Dict[str, Any]]
    timestamp: datetime


class PromptTemplate(BaseModel):
    id: Optional[str] = None
    name: str
    description: Optional[str] = None
    instructions: str
    model: Optional[str] = None
    is_active: bool = False
    date_created: Optional[datetime] = None
    date_updated: Optional[datetime] = None
    created_by: Optional[str] = None


class PromptTemplateRequest(BaseModel):
    name: str
    description: Optional[str] = None
    instructions: str
    model: Optional[str] = None
    created_by: Optional[str] = None


class PromptTemplateUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    instructions: Optional[str] = None
    model: Optional[str] = None


class PromptTemplatesResponse(BaseModel):
    templates: List[PromptTemplate]
    total_count: int


class PromptActivationRequest(BaseModel):
    template_id: str


class QAQuestion(BaseModel):
    id: Optional[str] = None
    question: str
    expected_answer: str
    category: Optional[str] = None
    difficulty: Optional[str] = None
    date_created: Optional[datetime] = None
    date_updated: Optional[datetime] = None
    created_by: Optional[str] = None


class QAQuestionRequest(BaseModel):
    question: str
    expected_answer: str
    category: Optional[str] = None
    difficulty: Optional[str] = None
    created_by: Optional[str] = None


class QAQuestionUpdateRequest(BaseModel):
    question: Optional[str] = None
    expected_answer: Optional[str] = None
    category: Optional[str] = None
    difficulty: Optional[str] = None


class QAQuestionsResponse(BaseModel):
    questions: List[QAQuestion]
    total_count: int


class TestResult(BaseModel):
    question_id: str
    actual_response: str
    timestamp: datetime
    source_id: str


class QATestExecutionRequest(BaseModel):
    source_id: str
    question_ids: Optional[List[str]] = None  # If None, run all questions


class QATestExecutionResponse(BaseModel):
    template_id: str
    template_name: str
    source_id: str
    total_questions: int
    executed_questions: int
    test_results: List[TestResult]
    execution_timestamp: datetime


class PromptTemplateWithResults(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    instructions: str
    model: Optional[str] = None
    is_active: bool
    date_created: Optional[datetime] = None
    date_updated: Optional[datetime] = None
    created_by: Optional[str] = None
    test_results: Optional[List[TestResult]] = None
    questions: Optional[List[QAQuestion]] = None


class QueryAnalysisRequest(BaseModel):
    user_query: str
    conversation_history: str


class QueryAnalysisResponse(BaseModel):
    needs_search: bool
    reasoning: str
    confidence: float


# Dropdown models for MCL/MAC hierarchical filtering
class DropdownFilterRequest(BaseModel):
    """Request model for dropdown filter endpoint"""
    # MCL filters
    chapter: Optional[str] = None  # Chapter filter (MCL Level 1)
    statute: Optional[str] = None  # Statute filter - act_info.act_document (MCL Level 2)
    # MAC filters
    department: Optional[str] = None  # Department filter (MAC Level 1)
    bureau: Optional[str] = None  # Bureau filter (MAC Level 2)


class ChapterItem(BaseModel):
    """Chapter item for dropdown (MCL)"""
    chapter: str
    description: str
    count: int


class StatuteItem(BaseModel):
    """Statute item for dropdown (MCL)"""
    statute: str  # act_info.act_document
    description: str  # act_info.act_description
    count: int


class SectionItem(BaseModel):
    """Section item for dropdown (MCL)"""
    title: str
    section_number: str


class DepartmentItem(BaseModel):
    """Department item for dropdown (MAC)"""
    department: str
    count: int


class BureauItem(BaseModel):
    """Bureau item for dropdown (MAC)"""
    bureau: str
    count: int


class RuleItem(BaseModel):
    """Rule/Title item for dropdown (MAC)"""
    title: str
    start: Optional[str] = None  # Rule start (e.g., "R 336.1201")
    end: Optional[str] = None  # Rule end (e.g., "336.1299")


class DropdownResponse(BaseModel):
    """Response model for dropdown filter endpoint"""
    source_id: str
    source_name: str
    source_type: str  # "mcl" or "mac"
    # MCL fields
    chapters: List[ChapterItem]
    statutes: List[StatuteItem]
    sections: List[SectionItem]
    # MAC fields
    departments: List[DepartmentItem]
    bureaus: List[BureauItem]
    rules: List[RuleItem]


class DocumentsFilterRequest(BaseModel):
    """Request model for POST documents filter endpoint"""
    # MCL filters
    chapters: Optional[List[str]] = None  # List of chapter numbers (MCL)
    statutes: Optional[List[str]] = None  # List of statute names / act_info.act_document (MCL)
    sections: Optional[List[str]] = None  # List of section numbers (MCL)
    # MAC filters
    departments: Optional[List[str]] = None  # List of department names (MAC)
    bureaus: Optional[List[str]] = None  # List of bureau names (MAC)
    # Pagination
    page: int = 1
    page_size: int = 20


class ProcessFileRequest(BaseModel):
    """Request model for AI file processing"""
    storage_path: str
    file_type: str


# ============================================
# Document Generation Models
# ============================================

class DocumentGenerateRequest(BaseModel):
    """Request model for generating/updating document content"""
    user_message: str
    agent_id: Optional[str] = None  # Optional - uses default document generation agent if not provided
    agent_instructions: Optional[str] = None  # When provided, used instead of fetching by agent_id (e.g. from MongoDB or frontend)
    summary: Optional[str] = None  # Summary override; if not provided, auto-fetched from MongoDB chat session

class DocumentChatRequest(BaseModel):
    """Request model for document chat (conversation for question collection)"""
    user_message: str  # Empty string for first message to start the conversation
    agent_id: Optional[str] = None
    agent_instructions: Optional[str] = None

class DocumentChatResponse(BaseModel):
    """Response model for document chat"""
    document_id: str
    project_id: str
    message: str
    summary_generated: bool
    summary: Optional[str] = None
    timestamp: datetime
class DocumentGenerateResponse(BaseModel):
    """Response model for document generation"""
    document_id: str
    project_id: str
    content: str
    title: str
    status: str
    word_count: int
    is_update: bool  # True if this was an update to existing content
    timestamp: datetime


class ProjectContextData(BaseModel):
    """Model for aggregated project context"""
    files: List[Dict[str, Any]]  # List of {name, ai_text, type}
    highlights: List[Dict[str, Any]]  # List of {text, note, color, tags}
    notes: List[Dict[str, Any]]  # List of {title, content}


class DocumentExportRequest(BaseModel):
    """Request model for document export"""
    format: str = "pdf"  # Currently only PDF supported


class DocumentSaveRequest(BaseModel):
    """Request model for saving document content (after stream)"""
    content: str
    user_message: str