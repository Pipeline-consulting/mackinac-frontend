"""
RAG-enabled streaming chat using DSPy ReAct for proper document retrieval.
"""

import dspy
import json
import asyncio
from typing import AsyncIterator
from dspy.predict.react import Tool
from backend.search_tools import SearchTools


class RAGStreamingChat(dspy.Module):
    """
    RAG-enabled streaming chat that uses ReAct for document retrieval,
    then streams the response word-by-word.
    """
    
    def __init__(self, vector_store=None):
        super().__init__()
        self.search_tools = SearchTools(vector_store=vector_store)
        
        # Use ReAct with search tools and max_iters to prevent infinite loops
        self.react_module = dspy.ReAct(
            "conversation_history, user_question -> answer",
            tools=[Tool(self.search_tools.search_similar_tool)],
            max_iters=3  # Limit iterations to prevent infinite loops
        )
    
    async def generate_stream(
        self, 
        conversation_history: str, 
        user_question: str,
        stream_format: str = "sse"
    ) -> AsyncIterator[str]:
        """
        Generate streaming response using ReAct for RAG, then simulate streaming.
        """
        # Clear previous search results and get initial context
        self.search_tools.clear_search_results()
        print(f"Performing single RAG search for: {user_question}")
        search_results = self.search_tools.search_similar_tool(user_question)
        sources = self.search_tools.get_sources_for_storage()
        print(f"Found {len(sources)} sources from search")
        
        # Send initial metadata with sources
        if stream_format == "sse":
            yield f"event: metadata\ndata: {json.dumps({'sources': sources, 'status': 'starting'})}\n\n"
        else:
            yield json.dumps({"type": "metadata", "sources": sources, "status": "starting"}) + "\n"
        
        try:
            print(f"Starting RAG streaming for query: {user_question}")
            
            # Use the already retrieved context (don't search again)
            print("Using already retrieved context for generation...")
            retrieved_context = search_results if search_results else "No relevant context found."
            
            # Create a simple predict module for response generation
            response_generator = dspy.ChainOfThought(
                "conversation_history, user_question, retrieved_context -> answer"
            )
            
            # Generate response with context
            result = response_generator(
                conversation_history=conversation_history,
                user_question=user_question,
                retrieved_context=retrieved_context
            )
            
            print(f"Response generation result type: {type(result)}")
            
            # Extract the answer
            full_response = ""
            if hasattr(result, 'answer'):
                full_response = result.answer
                print(f"Got generated answer: {full_response[:100]}...")
            else:
                full_response = str(result)
                print(f"Using str of result: {full_response[:100]}...")
            
            # Ensure we have content
            if not full_response or full_response.strip() == "":
                full_response = "I apologize, but I couldn't generate a proper response based on the available information."
            
            # Simulate streaming by breaking into words
            words = full_response.split()
            chunk_count = 0
            
            print(f"Streaming {len(words)} words...")
            
            for i, word in enumerate(words):
                chunk = word + (" " if i < len(words) - 1 else "")
                chunk_count += 1
                
                print(f"Streaming word {chunk_count}: '{chunk}'")
                
                # Send the chunk
                if stream_format == "sse":
                    yield f"event: content\ndata: {json.dumps({'content': chunk, 'chunk_number': chunk_count})}\n\n"
                else:
                    yield json.dumps({"type": "content", "content": chunk, "chunk_number": chunk_count}) + "\n"
                
                # Small delay for smooth streaming
                await asyncio.sleep(0.02)
            
            print(f"Streaming completed: {chunk_count} chunks, {len(full_response)} characters")
            
            # Send completion signal
            if stream_format == "sse":
                yield f"event: done\ndata: {json.dumps({'total_chunks': chunk_count, 'response_length': len(full_response)})}\n\n"
            else:
                yield json.dumps({"type": "done", "total_chunks": chunk_count, "response_length": len(full_response)}) + "\n"
                
        except Exception as e:
            print(f"Error in RAG streaming: {e}")
            import traceback
            traceback.print_exc()
            
            # Send error
            error_data = {"error": str(e), "type": "error"}
            if stream_format == "sse":
                yield f"event: error\ndata: {json.dumps(error_data)}\n\n"
            else:
                yield json.dumps(error_data) + "\n"
    
    def get_sources(self):
        """Get sources from any searches performed during this request."""
        return self.search_tools.get_sources_for_storage()