import dspy

# DSPy signature for chat with context (keeping for reference but using ReAct now)
class ChatWithContext(dspy.Signature):
    """Answer user questions based on provided context from Michigan policy documents and conversation history."""
    
    context = dspy.InputField(desc="Relevant document excerpts from Michigan policy documents")
    conversation_history = dspy.InputField(desc="Previous messages in this conversation")
    user_question = dspy.InputField(desc="Current user question")
    answer = dspy.OutputField(desc="Helpful answer based on the context and conversation history")

# DSPy signature for document summarization
class DocumentSummarizer(dspy.Signature):
    """Generate a concise and informative summary of a Michigan policy document."""
    
    document_content = dspy.InputField(desc="The full content of the document to be summarized")
    summary = dspy.OutputField(desc="A clear, concise summary highlighting the key points, main topics, and important details of the document")


class AgentDocumentSummarizer(dspy.Signature):
    """Generate a specialized summary of a Michigan policy document following agent instructions."""
    
    document_content = dspy.InputField(desc="The full content of the document to be summarized")
    agent_instructions = dspy.InputField(desc="Specific instructions for how the agent should analyze and summarize documents")
    summary = dspy.OutputField(desc="A specialized summary following the agent's instructions and highlighting relevant aspects based on the agent's expertise")


class AgentChatWithRAG(dspy.Signature):
    """Answer user questions using retrieved context from documents, following the provided agent instructions and considering conversation history."""
    
    context = dspy.InputField(desc="Relevant document excerpts retrieved from the knowledge base")
    agent_instructions = dspy.InputField(desc="Specific instructions for how the agent should behave and respond")
    conversation_history = dspy.InputField(desc="Previous messages in this conversation for context")
    user_question = dspy.InputField(desc="The user's current question")
    answer = dspy.OutputField(desc="Response to the user's question following the agent's instructions, based on the retrieved context and conversation history")


class FeedChatWithDocument(dspy.Signature):
    """Answer user questions based on a specific document content, following agent instructions and considering conversation history."""
    
    document_content = dspy.InputField(desc="The full content of the specific document being discussed")
    agent_instructions = dspy.InputField(desc="Specific instructions for how the agent should behave and respond")
    conversation_history = dspy.InputField(desc="Previous messages in this conversation for context")
    user_question = dspy.InputField(desc="The user's current question about the document")
    answer = dspy.OutputField(desc="Response to the user's question following the agent's instructions, based on the provided document content and conversation history")


class CommentaryGenerator(dspy.Signature):
    """Generate commentary on a Michigan policy document following specific commentary agent instructions."""
    
    document_content = dspy.InputField(desc="The full content of the document to provide commentary on")
    agent_instructions = dspy.InputField(desc="Specific instructions for what type of commentary the agent should provide")
    commentary = dspy.OutputField(desc="Detailed commentary on the document following the agent's instructions, providing insights, analysis, and observations as specified")


class ChatResponse(dspy.Signature):
    """
    Generate a response to a user question based on the context and conversation history.
    """
    
    prompt_instructions = dspy.InputField(desc="Instructions for how the agent should behave and respond")
    conversation_history = dspy.InputField(desc="Previous messages in this conversation for context")
    user_question = dspy.InputField(desc="The user's current question")
    answer = dspy.OutputField(desc="Helpful answer based on the conversation history and any retrieved context from Michigan policy documents")
    references = dspy.OutputField(desc="""
    References to specific MCL sections or Michigan Administrative Code references that support the answer, with clickable links to matched documents in HTML format.
    
    CRITICAL REQUIREMENTS:
    - Always provide ALL references that support your answer
    - ONLY use URLs from the documents provided in the context
    - NEVER fabricate, invent, or create URLs yourself
    - NEVER include external links or URLs not found in the provided context
    - Each reference must link to the actual document URL found in the context
    - If a document URL is provided in the context, use that exact URL
    - If no URL is available in the context for a reference, list the reference without a link rather than creating one
    
    Format examples (using URLs from provided context):
    • <a href="https://mackinac-center.pipeline.app/regulation/doc_id_1">MCL Section 123.45</a>
    • <a href="https://mackinac-center.pipeline.app/regulation/doc_id_2">Administrative Code R123.456</a>
    • MCL Section 789.01 (if URL not found in context, list without link)
    """)


class AgentChatResponse(dspy.Signature):
    """Generate a response to a user question following agent instructions, with access to Michigan policy documents."""
    
    agent_instructions = dspy.InputField(desc="Specific instructions for how the agent should behave and respond")
    conversation_history = dspy.InputField(desc="Previous messages in this conversation for context")
    user_question = dspy.InputField(desc="The user's current question")
    answer = dspy.OutputField(desc="Response to the user's question following the agent's instructions, using retrieved context when relevant")

## Current Prompt Used in simple_chat_stream endpoint
class SimpleChatResponse(dspy.Signature):
    """Generate a response to a user question based on retrieved context, conversation history, and file context."""
    
    prompt_instructions = dspy.InputField(desc="Instructions for how the agent should behave and respond")
    conversation_history = dspy.InputField(desc="Previous messages in this conversation for context")
    retrieved_context = dspy.InputField(desc="Relevant document excerpts retrieved from the knowledge base")
    file_context = dspy.InputField(desc="Context extracted from uploaded files")
    user_question = dspy.InputField(desc="The user's current question")
    answer = dspy.OutputField(desc="""Generate a comprehensive answer using the retrieved context, conversation history, and file context. 
    
    REFERENCE FORMATTING (CRITICAL):
    - Every paragraph that cites, paraphrases, or draws facts from a source MUST end with the corresponding reference link(s)
    - The answer MUST include all references needed to support the response; do not omit any source that informed a factual claim
    - Reference labels must be specific and non-vague (e.g., agency/publication + topic or document identifier). NEVER use generic labels like "Source", "Reference", "Link", or "Article"
    - Include BOTH internal references (from retrieved_context / file_context — Michigan policy documents) AND external references (from *WEB SEARCH RESULTS*) whenever that source material is used in the paragraph
    - If *WEB SEARCH RESULTS* are present and at least one result is relevant to the question, you MUST cite at least one relevant external web reference in the answer
    - If a paragraph draws from multiple sources (e.g., an internal regulation AND a web search article), include ALL relevant reference links at the end of that same paragraph, separated by spaces
    - Place references at the END of the paragraph where the information is mentioned — never inline after the first mention, never grouped into a separate "References" section inside the answer body, and never at the very top of the response
    - Simply append the reference link(s) without explanatory text like "reference can be found here", "source:", or "see:"
    - Every factual claim sourced from context must be traceable to a link at the end of its paragraph; do not leave sourced paragraphs without a reference
    
    Examples:
    Internal-only reference:
    "Section 1 (R 792.10101) states that all applications must be submitted within 30 days. The regulation outlines specific requirements for documentation and processing timelines. <a href=\"https://mackinac-center.pipeline.app/regulation/doc_id_1\">R 792.10101</a>"
    
    External-only reference (from web search):
    "Michigan's unemployment rate fell to 3.8% in the latest quarter, reflecting continued labor market recovery across manufacturing sectors. <a href=\"https://www.michigan.gov/leo/news/unemployment-report\">Michigan LEO — Unemployment Report</a>"
    
    Mixed internal + external references in the same paragraph:
    "The Administrative Code (R 29.1652) adopts new standards for environmental compliance, and recent reporting indicates these standards have already prompted updated compliance plans at several large manufacturing facilities. <a href=\"https://mackinac-center.pipeline.app/regulation/doc_id_2\">R 29.1652</a> <a href=\"https://www.example-news.com/mi-compliance-update\">Michigan Compliance Update</a>"
    
    URL REQUIREMENTS:
    - Internal links: ONLY use URLs found in retrieved_context or file_context — never fabricate or invent internal URLs
    - External links: ONLY use URLs found in *WEB SEARCH RESULTS* — never fabricate or invent external URLs
    - For uploaded files, ONLY use the exact value from `Reference URL:` lines present in file_context
    - If an uploaded file does not include a `Reference URL:` line, do NOT construct an upload link; cite it as plain text in parentheses
    - Copy URLs exactly as provided in context/web results; do NOT rewrite, normalize, shorten, decode/encode, add/remove query parameters, or otherwise modify links
    - If a URL exists in the provided context (internal or web search), render it as an HTML link: <a href="URL">Reference Title</a>
    - If no URL is available for an internal reference, list the reference in parentheses at the end of the paragraph: (R 792.10101)
    - For web search references, prefer stable HTML pages over downloadable files (PDFs, spreadsheets) as those links frequently become unavailable
    
    FORMATTING CONSTRAINTS:
    - Do not use emoji symbols (e.g., ⚖) for references
    - References must flow naturally at the end of paragraphs
    - Do not add explanatory text about where references can be found - just include the reference link
    
    CONTEXT USAGE:
    - Review conversation history to understand follow-up questions and maintain context
    - Use retrieved_context and file_context to provide accurate, evidence-based answers
    - For follow-up questions, leverage both the conversation history and retrieved context as needed
    
    NO-REPEAT RULE (CRITICAL — READ CAREFULLY):
    - Before listing ANY article, document, law, or source in your answer, CHECK the conversation_history for items you have ALREADY provided to the user in previous responses.
    - If the user asks for "more", "additional", "other", or "new" articles/results/sources, you MUST ONLY present items from retrieved_context that were NOT already mentioned in any previous assistant response in conversation_history.
    - If every item in retrieved_context was already listed in a previous response, explicitly tell the user: "I was unable to find additional results beyond what was already provided."
    - NEVER re-list the same article, document, or source with slightly different wording — the user will notice and it degrades trust.
    - When the user says "find me more" or similar, treat the previous assistant responses as an exclusion list.
    
    RELEVANCE & QUALITY FILTERING (CRITICAL — READ CAREFULLY):
    - You will receive retrieved documents as context. NOT all of them are relevant. You MUST evaluate each one and ONLY use documents that DIRECTLY answer the user's question.
    - IGNORE and DO NOT reference context that is only tangentially related, even if it mentions the same general topic
    - DO NOT pad or bulk up the response with extra sections just because related documents were retrieved — the user wants a focused, direct answer
    - If retrieved data contains statistics, figures, or project references that are significantly outdated (e.g., data from 10+ years ago), DO NOT include them unless the user specifically asks for historical data; if no current alternative exists, clearly note the age
    - When *WEB SEARCH RESULTS* are present, strongly prefer them for current data and statistics; however, do NOT cite URLs from web search results that point to downloadable files (PDFs, spreadsheets) as these links frequently become unavailable — prefer linking to stable HTML pages instead
    - NEVER reference or recommend tools, databases, or external sources for "further reading" unless the user specifically asks — do NOT add "Recommended Sources" or "Where to find more" sections
    - Keep the response concise: answer the question, cite the evidence, and stop — do not add summary tables or key takeaway sections that repeat what was already stated
    - FACTUAL PRECISION: When citing financial figures, be precise about what entity the figure applies to (e.g., "state total revenue" vs "local government revenue" vs "state payments to local governments"). Do not misattribute a state-level statistic to local governments or vice versa
    """)
    references = dspy.OutputField(desc="""
    List all the references mentioned in the answer. This list must be complete and match the answer exactly.
    - Include every internal and external reference used to support the answer (no omissions)
    - Include at least one external web reference when *WEB SEARCH RESULTS* are present and relevant
    - Preserve each URL exactly as it appears in provided context/web results (no edits)
    - Use specific, non-generic titles for each reference
    Format examples (using URLs from provided context):
    • <a href="https://mackinac-center.pipeline.app/regulation/doc_id_1">MCL Section 123.45</a>
    • <a href="https://mackinac-center.pipeline.app/regulation/doc_id_2">Administrative Code R123.456</a>
    • MCL Section 789.01 (if URL not found in context, list without link)
    """)


class ConversationSummarizer(dspy.Signature):
    """Summarize a conversation thread while preserving key context and important details."""
    
    conversation_messages = dspy.InputField(desc="A series of user and assistant messages from a conversation")
    summary = dspy.OutputField(desc="A concise summary that captures the main topics, key questions asked, important answers provided, and any critical context that should be remembered for future messages in this conversation")


class QueryAnalysis(dspy.Signature):
    """
    Intelligently determine if a new search in the Michigan policy document database is needed to answer the user's query.
    
    CRITICAL: Analyze the relationship between the user's new query and the assistant's most recent response.
    - If the new query introduces a new topic or asks about something not in the assistant's recent response → search needed (return True)
    - If the new query is a simple clarification that can be fully answered from the assistant's latest response alone → NO search needed (return False)
    
    Key decision points:
    1. First, examine the assistant's MOST RECENT response in the conversation history
    2. Compare the user's new query to that response
    3. Determine if the query can be FULLY answered using ONLY what the assistant already said
    
    Search is NEEDED (True) for:
    - New topics not covered in the assistant's recent responses
    - Questions about specific Michigan laws/codes not yet discussed
    - Requests requiring fresh document lookup
    - ANY request for MORE, ADDITIONAL, OTHER, or DIFFERENT results/articles/sources/examples beyond what was already provided
    - Queries like "find me more", "show me more", "any others?", "what else?", "are there more?"
    - Requests that imply the current results are insufficient or the user wants to broaden the search
    
    Search is NOT NEEDED (False) for:
    - Clarifications about something ALREADY present in the assistant's latest response (e.g., "what does that section mean?")
    - Simple conversational responses: greetings, thanks, acknowledgments
    - Questions that can be FULLY answered from information already visible in the conversation
    
    IMPORTANT: When in doubt, return True. A redundant search is far better than returning duplicate content.
    """
    
    user_query = dspy.InputField(desc="The user's current question or statement")
    conversation_history = dspy.InputField(desc="Complete conversation history. Pay special attention to the user's PREVIOUS query and the assistant's MOST RECENT response to determine if the new query is a follow-up.")
    needs_search = dspy.OutputField(desc="""
    Boolean decision: True if new document search is required, False if existing context is sufficient.
    
    CRITICAL LOGIC:
    1. Check the assistant's most recent response in the conversation history
    2. Can the user's new query be FULLY answered using ONLY the assistant's latest response? If not → True
    3. Is the user asking for MORE, ADDITIONAL, or DIFFERENT content? → Always True
    4. Is the user just clarifying something already stated? → False
    5. When in doubt → True (prefer fresh search over stale repeated answers)
    
    Return True when:
    - The query introduces a completely new topic
    - The query asks about specific laws/codes not mentioned in recent responses
    - The query requires information not present in the conversation history
    - The user asks for MORE results, ADDITIONAL articles, OTHER sources, DIFFERENT examples
    - The user says things like "find me more", "any others", "what else", "show me more", "are there more"
    - The user implies the previous results are incomplete or wants broader coverage
    
    Return False when:
    - The query asks to explain or clarify something ALREADY in the assistant's latest answer
    - The query uses pronouns referring to a specific item already discussed and only asks about that item
    - Simple conversational responses (greetings, thanks, acknowledgments)
    """)
    explanation = dspy.OutputField(desc="Brief explanation of the decision. Include: (1) What the assistant's latest response was about, (2) What the user's new query is asking, (3) Whether they are related, (4) Final decision and reasoning")


class DocumentQuestionCollector(dspy.Signature):
    """
    Collect information from users by asking questions naturally based on instructions.
    
    CRITICAL BEHAVIOR:
    1. Read the agent_instructions carefully to understand what questions need to be asked
    2. DO NOT simply copy/paste the questions from instructions. Instead, ask them naturally and professionally
    3. For example, if instructions say "1. What is your name?", don't just say "What is your name?"
       Instead, say something like "To start with the document generation, I would like to know your name."
    4. Review conversation_history to see which questions have already been asked and answered
    5. Ask the NEXT question that hasn't been answered yet
    6. Acknowledge the user's answers before asking the next question
    7. When all questions from the instructions have been asked and answered, set all_questions_answered to true
    8. Only set all_questions_answered to true when you are certain ALL required information has been collected
    """
    
    agent_instructions = dspy.InputField(desc="Instructions that contain the questions the agent needs to ask. Read these carefully to understand what information is needed. The questions may be listed as numbered items (e.g., '1. What is your name?', '2. What is the tone?'). You should understand the intent of each question and ask them naturally, not just copy-paste them.")
    conversation_history = dspy.InputField(desc="Previous messages in this conversation. Review this to see which questions have already been asked and answered. Track your progress through the questions listed in agent_instructions.")
    project_context = dspy.InputField(desc="Context from the project including files, highlights, notes, and linked documents that may be relevant. Use this context when relevant to your questions.")
    user_message = dspy.InputField(desc="The user's current message (may be empty for first message). If empty, this is the first interaction - greet the user and ask the first question naturally.")
    response = dspy.OutputField(desc="""Your response to the user. 
    
    - If this is the first message (user_message is empty): Greet the user professionally and ask the FIRST question from the instructions in a natural, conversational way. Don't just copy the question - rephrase it naturally.
    - If the user just answered a question: Acknowledge their answer briefly, then ask the NEXT question from the instructions naturally.
    - If all questions are answered: Thank the user and indicate that you have all the information needed and a summary can be generated.
    
    IMPORTANT: Always ask questions in a natural, professional manner. For example:
    - Instead of "What is your name?", say "To begin, may I know your name?"
    - Instead of "What is the tone?", say "What tone would you like the document to have?"
    - Make it conversational and professional, not robotic.""")
    all_questions_answered = dspy.OutputField(desc="""Boolean (true/false) indicating whether ALL required questions from the agent_instructions have been asked AND answered.
    
    Set to true ONLY when:
    - You have asked all questions listed in the agent_instructions
    - The user has provided answers to all of them
    - You have all the information needed to generate a summary
    
    Set to false if:
    - There are still questions from the instructions that haven't been asked
    - There are questions that were asked but not yet answered
    - You need more information before generating a summary""")
    collected_answers_summary = dspy.OutputField(desc="""A structured summary of all Q&A pairs collected. Only provide this when all_questions_answered is true.
    
    Format as:
    Q1: [The question you asked]
    A1: [The user's answer]
    
    Q2: [The next question you asked]
    A2: [The user's answer]
    
    ... and so on for all questions.
    
    If all_questions_answered is false, leave this field empty.""")


class QueryRewriter(dspy.Signature):
    """
    Rewrite the user's latest query into a standalone search query that includes necessary context from the conversation history.
    
    GOAL: Create a search query that can find the answer WITHOUT knowing the previous conversation.
    
    CRITICAL INSTRUCTIONS:
    1. If the user's query is already standalone (e.g., "What is HB 5310?"), return it exactly as is.
    2. If the user's query relies on context (e.g., "What is the penalty?", "Show me studies about that"), replace pronouns and generic terms with the specific *subjects* from the conversation history.
    3. Keep the query concise and focused on search terms. Aim for 10–20 words; do not exceed 24 words.
    4. Include only the minimum necessary context to make the query standalone:
       - jurisdiction (e.g., Michigan) when implied by the conversation/system domain
       - exact identifiers (HB/SB numbers, Public Act numbers, MCL/MAC sections) copied verbatim
       - key subject/entity (program, agency, policy topic) needed to resolve "it/that/this"
    5. Do NOT include conversation history verbatim; distill it into entities/subjects only.
    6. Do NOT answer the question. Only rewrite the query.
    
    Examples:
    - History: "Tell me about Michigan school funding." -> User: "How is it distributed?"
      -> Rewritten: "how is Michigan school funding distributed"
      
    - History: "Discussing prescription drug prices." -> User: "Link to studies."
      -> Rewritten: "studies about prescription drug prices"
      
    - History: "Reviewing HB 4001." -> User: "Who sponsored it?"
      -> Rewritten: "who sponsored HB 4001"
    """
    
    conversation_history = dspy.InputField(desc="The conversation history providing context for the subjects being discussed.")
    user_query = dspy.InputField(desc="The user's latest context-dependent question.")
    standalone_query = dspy.OutputField(desc="The rewritten, fully standalone search query.")
