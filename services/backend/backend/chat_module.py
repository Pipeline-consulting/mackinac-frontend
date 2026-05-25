import dspy
from dspy.predict.react import Tool
from backend.search_tools import SearchTools
from backend.signatures import ChatResponse, AgentChatResponse
from backend.prompt_manager import PromptManager
import json
import os
from openai import OpenAI


class ChatResponseGenerator(dspy.Module):
    """
    Generate a response to a user question based on the context and conversation history,
    including references to relevant MCL sections or Michigan Administrative Code documents.

    **OUTPUT**
    1. A clear answer to the user's question
    2. Citations to specific MCL sections or Michigan Administrative Code references that support the answer
    3. Direct quotes or summaries from the relevant legal documents when appropriate

    **RULES**
    If the user's question is not related to the context, you should say "I'm sorry, I don't know how to answer that question."
    If the user's question is related to the context, you should answer the question based on the context.
    
    **DATA ACCURACY RULES**
    - Do NOT perform mathematical calculations (e.g., summing columns in a table) yourself. LLMs often fail at arithmetic.
    - If a total is provided in the source text, cite it.
    - If no total is provided, either leave the total row blank or explicitly state "Total not provided in source."
    - Do NOT attempt to guess a "Grand Estimate" if the numbers do not add up.

    **SOURCE PRIORITIZATION RULES**
    - ALWAYS prioritize official Michigan government sources (.gov) over third-party aggregators (e.g., Legiscan, Ballotpedia, MLive).
    - If the same information is available from both a .gov source and a .com source, you MUST cite the .gov source.
    """

    def __init__(self, vector_store=None, search_tools=None):
        super().__init__()
        self.search_tools = search_tools or SearchTools(vector_store=vector_store)
        self.prompt_manager = PromptManager()
        # Initialize ReAct module with signature class - let the agent decide when to search
        self.response_generator = dspy.ReAct(
            ChatResponse,
            tools=[Tool(self.search_tools.search_similar_tool)],
            max_iters=1,
        )

    def forward(self, **kwargs):
        """Generate a response to a user question based on the context and conversation history."""
        # Clear previous search results
        self.search_tools.clear_search_results()
        
        # DSPy modules should use **kwargs pattern for flexibility
        _response = self.response_generator(**kwargs)
        return _response

    def get_sources(self):
        """Get sources from any searches performed during this request."""
        return self.search_tools.get_sources_for_storage()


class AgentChatResponseGenerator(dspy.Module):
    """Generate a response to a user question following agent instructions, with RAG capabilities."""

    def __init__(self, vector_store=None, search_tools=None):
        super().__init__()
        self.search_tools = search_tools or SearchTools(vector_store=vector_store)
        self.prompt_manager = PromptManager()
        # Initialize ReAct module with agent instructions - let the agent decide when to search
        self.response_generator = dspy.ReAct(
            AgentChatResponse, tools=[Tool(self.search_tools.search_similar_tool)]
        )

    def forward(self, **kwargs):
        """Generate a response following agent instructions and using RAG when needed."""
        # Clear previous search results
        self.search_tools.clear_search_results()
        # DSPy modules should use **kwargs pattern for flexibility
        return self.response_generator(**kwargs)

    def get_sources(self):
        """Get sources from any searches performed during this request."""
        return self.search_tools.get_sources_for_storage()


class StreamingChatResponseGenerator(dspy.Module):
    """Generate a streaming response to a user question based on the context and conversation history using proper DSPy streaming."""

    def __init__(self, vector_store=None, search_tools=None):
        super().__init__()
        self.search_tools = search_tools or SearchTools(vector_store=vector_store)
        self.prompt_manager = PromptManager()
        # Use a simple Predict module for streaming
        self.response_generator = dspy.Predict(ChatResponse)

    def forward(self, prompt_instructions: str, conversation_history: str, user_question: str):
        """Generate a response using DSPy streaming - this will be called by dspy.streamify."""
        # Clear previous search results
        self.search_tools.clear_search_results()
        
        # First, perform search to get context
        search_results = self.search_tools.search_similar_tool(user_question)
        retrieved_context = (
            search_results if search_results else "No relevant context found."
        )
        
        # Get sources for metadata
        sources = self.search_tools.get_sources_for_storage()
        
        # Use the Predict module to generate response
        # This will be streamed by dspy.streamify
        response = self.response_generator(
            prompt_instructions=prompt_instructions,
            conversation_history=conversation_history,
            user_question=user_question
        )
        
        # Add sources to the response
        response.sources = sources
        response.context = retrieved_context
        
        return response

    def get_sources(self):
        """Get sources from any searches performed during this request."""
        return self.search_tools.get_sources_for_storage()
