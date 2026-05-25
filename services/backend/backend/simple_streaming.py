"""
Simple DSPy streaming implementation following the official docs pattern.
"""

import os
import dspy
import json
import asyncio
from typing import AsyncIterator
from contextlib import asynccontextmanager
from dspy.predict.react import Tool
from backend.search_tools import SearchTools


class SimpleDSPyStreaming(dspy.Module):
    """
    Simple streaming implementation following DSPy docs exactly.
    """
    
    def __init__(self, vector_store=None):
        super().__init__()
        self.search_tools = SearchTools(vector_store=vector_store)
        
        # Use ReAct with search tools like the working ChatResponseGenerator
        self.react_module = dspy.ReAct(
            "conversation_history, user_question -> answer",
            tools=[Tool(self.search_tools.search_similar_tool)]
        )
        
        # Also create a simple predict module for fallback streaming
        self.simple_predict = dspy.Predict("conversation_history, user_question, retrieved_context -> answer")
        
        # Enable streaming on the simple predict module (ReAct doesn't support streaming)
        self.stream_predict = dspy.streamify(
            self.simple_predict,
            stream_listeners=[dspy.streaming.StreamListener(signature_field_name="answer")],
        )
    
    async def _collect_dspy_stream(self, formatted_question: str):
        """Helper to collect DSPy stream and avoid task context issues"""
        try:
            # Create a new task to isolate the DSPy streaming context
            chunks = []
            
            async def collect_chunks():
                try:
                    output_stream = self.stream_predict(question=formatted_question)
                    async for chunk in output_stream:
                        if isinstance(chunk, dspy.streaming.StreamResponse):
                            chunks.append(chunk.chunk)
                        elif isinstance(chunk, dspy.Prediction):
                            break
                except Exception as inner_e:
                    print(f"Inner stream error: {inner_e}")
                return chunks
            
            # Run the collection in a separate task
            result = await collect_chunks()
            return result
            
        except Exception as e:
            print(f"Error collecting DSPy stream: {e}")
            return []

    async def generate_stream(
        self, 
        conversation_history: str, 
        user_question: str,
        stream_format: str = "sse"
    ) -> AsyncIterator[str]:
        """
        Generate streaming response using DSPy's streamify exactly as in the docs.
        """
        # Clear previous search results and get context
        self.search_tools.clear_search_results()
        search_results = self.search_tools.search_similar_tool(user_question)
        retrieved_context = search_results if search_results else "No relevant context found."
        sources = self.search_tools.get_sources_for_storage()
        
        # Send initial metadata
        if stream_format == "sse":
            yield f"event: metadata\ndata: {json.dumps({'sources': sources, 'status': 'starting'})}\n\n"
        else:
            yield json.dumps({"type": "metadata", "sources": sources, "status": "starting"}) + "\n"
        
        try:
            print(f"Calling DSPy streamify with: conversation_history={conversation_history[:50]}..., user_question={user_question}, retrieved_context={retrieved_context[:50]}...")
            
            # Call the streamified predictor - following docs exactly
            stream_response = self.stream_predict(
                conversation_history=conversation_history,
                user_question=user_question,
                retrieved_context=retrieved_context
            )
            
            print(f"Got stream_response type: {type(stream_response)}")
            
            chunk_count = 0
            full_response = ""
            
            # Use DSPy's native streaming correctly following the documentation
            print("Starting native DSPy streaming...")
            
            print("Calling DSPy streamify with simple question format...")
            
            # Format the question to include context (like the working test)
            formatted_question = f"Context: {retrieved_context[:500]}...\n\nConversation: {conversation_history}\n\nQuestion: {user_question}"
            
            # Call streamify exactly like the working test
            output_stream = self.stream_predict(question=formatted_question)
            
            print(f"Got output_stream type: {type(output_stream)}")
            
            # Collect DSPy stream chunks using helper method
            print("Collecting DSPy stream chunks...")
            stream_chunks = await self._collect_dspy_stream(formatted_question)
            
            print(f"Collected {len(stream_chunks)} chunks from DSPy")
            
            # Stream the collected chunks
            for content in stream_chunks:
                full_response += content
                chunk_count += 1
                
                print(f"Streaming chunk {chunk_count}: '{content}'")
                
                # Send the chunk in SSE format
                if stream_format == "sse":
                    yield f"event: content\ndata: {json.dumps({'content': content, 'chunk_number': chunk_count})}\n\n"
                else:
                    yield json.dumps({"type": "content", "content": content, "chunk_number": chunk_count}) + "\n"
                
                # Small delay for smooth streaming
                await asyncio.sleep(0.02)
            
            # If no streaming chunks were received, fallback
            if chunk_count == 0:
                print("No streaming chunks received, falling back...")
                basic_response = self.predict(question=formatted_question)
                
                if hasattr(basic_response, 'answer'):
                    full_response = basic_response.answer
                else:
                    full_response = str(basic_response)
                
                # Simulate streaming
                words = full_response.split()
                for i, word in enumerate(words):
                    chunk = word + (" " if i < len(words) - 1 else "")
                    chunk_count += 1
                    
                    if stream_format == "sse":
                        yield f"event: content\ndata: {json.dumps({'content': chunk, 'chunk_number': chunk_count})}\n\n"
                    else:
                        yield json.dumps({"type": "content", "content": chunk, "chunk_number": chunk_count}) + "\n"
                    
                    await asyncio.sleep(0.02)
            
            print(f"Streaming completed: {chunk_count} chunks, {len(full_response)} characters")
            
            # Send completion signal
            if stream_format == "sse":
                yield f"event: done\ndata: {json.dumps({'total_chunks': chunk_count, 'response_length': len(full_response)})}\n\n"
            else:
                yield json.dumps({"type": "done", "total_chunks": chunk_count, "response_length": len(full_response)}) + "\n"
                
        except Exception as e:
            print(f"Error in streaming: {e}")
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