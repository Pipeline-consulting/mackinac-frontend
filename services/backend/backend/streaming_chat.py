"""
Streaming chat module with proper DSPy streaming support and SSE/StreamingResponse endpoints.
"""

import dspy
import json
import asyncio
from typing import AsyncIterator, Optional, Dict, Any
from dspy.predict.react import Tool
from backend.search_tools import SearchTools


class DSPyStreamingChatGenerator(dspy.Module):
    """
    Generate streaming chat responses using DSPy's native streaming capabilities.
    """
    
    def __init__(self, vector_store=None):
        super().__init__()
        self.search_tools = SearchTools(vector_store=vector_store)
        
        # Use basic Predict for streaming support (as per DSPy docs)
        self.response_generator = dspy.Predict(
            "conversation_history, user_question, retrieved_context -> answer"
        )
        
        # Create streamified version
        self.stream_predict = dspy.streamify(
            self.response_generator,
            stream_listeners=[dspy.streaming.StreamListener(signature_field_name="answer")]
        )
    
    async def generate_stream(
        self, 
        conversation_history: str, 
        user_question: str,
        stream_format: str = "sse"  # "sse" or "json"
    ) -> AsyncIterator[str]:
        """
        Generate a streaming response using DSPy's streamify functionality.
        
        Args:
            conversation_history: Previous conversation context
            user_question: The user's current question
            stream_format: Output format - "sse" for Server-Sent Events, "json" for JSON chunks
            
        Yields:
            Formatted streaming chunks based on stream_format
        """
        # Clear previous search results
        self.search_tools.clear_search_results()
        
        # First, perform search to get context
        search_results = self.search_tools.search_similar_tool(user_question)
        retrieved_context = search_results if search_results else "No relevant context found."
        
        # Get sources before streaming starts
        sources = self.search_tools.get_sources_for_storage()
        
        # Send initial metadata
        if stream_format == "sse":
            yield f"event: metadata\ndata: {json.dumps({'sources': sources, 'status': 'starting'})}\n\n"
        else:
            yield json.dumps({"type": "metadata", "sources": sources, "status": "starting"}) + "\n"
        
        try:
            print(f"Starting native DSPy streaming for query: {user_question}")
            
            # Use DSPy's native streaming
            chunk_count = 0
            full_response = ""
            
            print("Calling DSPy streamify...")
            
            # Call the streamified predictor - this should return an iterator of streaming responses
            stream_response = self.stream_predict(
                conversation_history=conversation_history,
                user_question=user_question,
                retrieved_context=retrieved_context
            )
            
            print(f"Got stream_response: {type(stream_response)}")
            
            # Process the streaming response
            try:
                # Handle both sync and async iterators
                if hasattr(stream_response, '__aiter__'):
                    print("Processing async stream...")
                    async for response in stream_response:
                        print(f"Stream response type: {type(response)}, content: {response}")
                        chunk_count += 1
                        
                        # Check if this is a StreamResponse with content
                        if hasattr(response, 'content'):
                            content = response.content
                            full_response += content
                            
                            # Format and yield the chunk
                            if stream_format == "sse":
                                yield f"event: content\ndata: {json.dumps({'content': content, 'chunk_number': chunk_count})}\n\n"
                            else:
                                yield json.dumps({"type": "content", "content": content, "chunk_number": chunk_count}) + "\n"
                        
                        # Check if this is the final prediction
                        elif hasattr(response, 'answer'):
                            print(f"Got final prediction: {response.answer}")
                            # This is the final result - we've already streamed the content
                            pass
                        
                        # Small delay
                        await asyncio.sleep(0.001)
                        
                elif hasattr(stream_response, '__iter__'):
                    print("Processing sync stream...")
                    for response in stream_response:
                        print(f"Stream response type: {type(response)}, content: {response}")
                        chunk_count += 1
                        
                        # Check if this is a StreamResponse with content
                        if hasattr(response, 'content'):
                            content = response.content
                            full_response += content
                            
                            # Format and yield the chunk
                            if stream_format == "sse":
                                yield f"event: content\ndata: {json.dumps({'content': content, 'chunk_number': chunk_count})}\n\n"
                            else:
                                yield json.dumps({"type": "content", "content": content, "chunk_number": chunk_count}) + "\n"
                        
                        # Check if this is the final prediction
                        elif hasattr(response, 'answer'):
                            print(f"Got final prediction: {response.answer}")
                            # This is the final result
                            pass
                        
                        # Small delay to allow other async operations
                        await asyncio.sleep(0.001)
                
                else:
                    print(f"Stream response is not iterable, using as final result: {stream_response}")
                    # Fallback: treat as final result and simulate streaming
                    answer_text = ""
                    if hasattr(stream_response, 'answer'):
                        answer_text = stream_response.answer
                    else:
                        answer_text = str(stream_response)
                    
                    # Fallback to word-by-word streaming
                    words = answer_text.split()
                    for i, word in enumerate(words):
                        chunk = word + (" " if i < len(words) - 1 else "")
                        full_response += chunk
                        chunk_count += 1
                        
                        if stream_format == "sse":
                            yield f"event: content\ndata: {json.dumps({'content': chunk, 'chunk_number': chunk_count})}\n\n"
                        else:
                            yield json.dumps({"type": "content", "content": chunk, "chunk_number": chunk_count}) + "\n"
                        
                        await asyncio.sleep(0.02)
                
            except Exception as stream_error:
                print(f"Error in streaming: {stream_error}")
                # Fallback to non-streaming mode
                result = self.response_generator(
                    conversation_history=conversation_history,
                    user_question=user_question,
                    retrieved_context=retrieved_context
                )
                
                answer_text = result.answer if hasattr(result, 'answer') else str(result)
                words = answer_text.split()
                for i, word in enumerate(words):
                    chunk = word + (" " if i < len(words) - 1 else "")
                    full_response += chunk
                    chunk_count += 1
                    
                    if stream_format == "sse":
                        yield f"event: content\ndata: {json.dumps({'content': chunk, 'chunk_number': chunk_count})}\n\n"
                    else:
                        yield json.dumps({"type": "content", "content": chunk, "chunk_number": chunk_count}) + "\n"
                    
                    await asyncio.sleep(0.02)
            
            print(f"Finished DSPy streaming: {chunk_count} chunks, {len(full_response)} chars")
            
            # Send completion signal
            if stream_format == "sse":
                yield f"event: done\ndata: {json.dumps({'total_chunks': chunk_count, 'response_length': len(full_response)})}\n\n"
            else:
                yield json.dumps({"type": "done", "total_chunks": chunk_count, "response_length": len(full_response)}) + "\n"
                
        except Exception as e:
            # Send error
            error_data = {"error": str(e), "type": "error"}
            if stream_format == "sse":
                yield f"event: error\ndata: {json.dumps(error_data)}\n\n"
            else:
                yield json.dumps(error_data) + "\n"
            raise
    
    async def _process_stream(self, stream_response):
        """
        Process the DSPy stream response and yield tokens asynchronously.
        """
        # If stream_response is already an async generator, use it directly
        if hasattr(stream_response, '__aiter__'):
            async for item in stream_response:
                yield item
        # If it's a sync generator, wrap it
        elif hasattr(stream_response, '__iter__'):
            for item in stream_response:
                yield item
                await asyncio.sleep(0)  # Allow other async operations
        else:
            # If it's not iterable, it might be the final result
            yield stream_response
    
    def get_sources(self):
        """Get sources from any searches performed during this request."""
        return self.search_tools.get_sources_for_storage()


class DSPyStreamingChatWithRAG(dspy.Module):
    """
    Streaming chat with ReAct for more complex reasoning tasks.
    Falls back to simulated streaming if native streaming isn't available.
    """
    
    def __init__(self, vector_store=None):
        super().__init__()
        self.search_tools = SearchTools(vector_store=vector_store)
        
        # Try to use ReAct for better reasoning
        self.response_generator = dspy.ReAct(
            "conversation_history, user_question -> answer",
            tools=[Tool(self.search_tools.search_similar_tool)]
        )
        
        # Fallback to ChainOfThought for guaranteed streaming
        self.streaming_generator = dspy.ChainOfThought(
            "conversation_history, user_question, retrieved_context -> answer"
        )
    
    async def generate_stream(
        self, 
        conversation_history: str, 
        user_question: str,
        use_react: bool = False,
        stream_format: str = "sse"
    ) -> AsyncIterator[str]:
        """
        Generate streaming response with optional ReAct reasoning.
        
        Args:
            conversation_history: Previous conversation context
            user_question: The user's current question
            use_react: Whether to use ReAct (non-streaming) or ChainOfThought (streaming)
            stream_format: Output format - "sse" or "json"
        """
        self.search_tools.clear_search_results()
        
        if use_react:
            # Use ReAct for complex reasoning, simulate streaming
            yield await self._simulate_streaming(
                conversation_history, 
                user_question, 
                stream_format
            )
        else:
            # Use native DSPy streaming
            generator = DSPyStreamingChatGenerator(self.search_tools.vector_store)
            async for chunk in generator.generate_stream(
                conversation_history, 
                user_question, 
                stream_format
            ):
                yield chunk
    
    async def _simulate_streaming(
        self, 
        conversation_history: str, 
        user_question: str,
        stream_format: str
    ) -> AsyncIterator[str]:
        """
        Generate full response with ReAct and simulate streaming.
        """
        try:
            # Generate full response
            result = self.response_generator(
                conversation_history=conversation_history,
                user_question=user_question
            )
            
            sources = self.search_tools.get_sources_for_storage()
            
            # Send metadata
            if stream_format == "sse":
                yield f"event: metadata\ndata: {json.dumps({'sources': sources, 'status': 'starting', 'mode': 'simulated'})}\n\n"
            else:
                yield json.dumps({"type": "metadata", "sources": sources, "status": "starting", "mode": "simulated"}) + "\n"
            
            # Simulate streaming by sending words
            if hasattr(result, 'answer'):
                words = result.answer.split()
                for i, word in enumerate(words):
                    chunk = word + (" " if i < len(words) - 1 else "")
                    
                    if stream_format == "sse":
                        yield f"event: content\ndata: {json.dumps({'content': chunk, 'chunk_number': i + 1})}\n\n"
                    else:
                        yield json.dumps({"type": "content", "content": chunk, "chunk_number": i + 1}) + "\n"
                    
                    await asyncio.sleep(0.02)  # Simulate streaming delay
                
                # Send completion
                if stream_format == "sse":
                    yield f"event: done\ndata: {json.dumps({'total_chunks': len(words), 'response_length': len(result.answer)})}\n\n"
                else:
                    yield json.dumps({"type": "done", "total_chunks": len(words), "response_length": len(result.answer)}) + "\n"
            
        except Exception as e:
            error_data = {"error": str(e), "type": "error"}
            if stream_format == "sse":
                yield f"event: error\ndata: {json.dumps(error_data)}\n\n"
            else:
                yield json.dumps(error_data) + "\n"
            raise
    
    def get_sources(self):
        """Get sources from any searches performed during this request."""
        return self.search_tools.get_sources_for_storage()