import os
import time
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any, Tuple
from pymongo import MongoClient
from bson import ObjectId
from backend.models import TestResult, QATestExecutionRequest, QATestExecutionResponse, QAQuestion
from backend.qa_manager import QAManager
from backend.prompt_manager import PromptManager
from backend.chat_module import ChatResponseGenerator
from backend.vector_store import VectorStore
from pinecone import Pinecone
import dspy
from concurrent.futures import ThreadPoolExecutor, as_completed

class TestExecutionManager:
    """Manages Q&A test execution against active prompt templates."""
    
    def __init__(self, db=None):
        """Initialize test execution manager."""
        if db is not None:
            # Use provided database connection
            self.db = db
            self.prompts_collection = self.db.prompt_templates
        else:
            # Create new MongoDB connection
            self.mongo_client = MongoClient(os.getenv("MONGO_CONN"))
            self.db = self.mongo_client[os.getenv("MONGO_DB_NAME", "mackinac")]
            self.prompts_collection = self.db.prompt_templates
        
        # Initialize Pinecone client
        self.pinecone_client = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))
        
        # Initialize managers
        self.qa_manager = QAManager(db=self.db)
        self.prompt_manager = PromptManager(db=self.db)
    
    def _execute_single_test(
        self,
        question: QAQuestion,
        chat_generator: ChatResponseGenerator,
        instructions: str,
        source_id: str,
        llm,
        question_index: int,
        total_questions: int
    ) -> Optional[TestResult]:
        """Execute a single test for a question."""
        try:
            print(f"Testing question {question_index}/{total_questions}: {question.question[:50]}...")
            
            # Generate response using the active template
            with dspy.context(lm=llm):
                start_time = time.time()
                response = chat_generator(
                    prompt_instructions=instructions,
                    conversation_history="No previous conversation.",
                    user_question=question.question
                )
                end_time = time.time()
                print(f"Response generated in {end_time - start_time:.2f} seconds for question {question_index}/{total_questions}")
            
            # Create test result
            test_result = TestResult(
                question_id=question.id,
                actual_response=response.answer,
                timestamp=datetime.now(timezone.utc),
                source_id=source_id
            )
            
            print(f"✅ Question {question_index}/{total_questions} completed")
            return test_result
            
        except Exception as e:
            print(f"❌ Error testing question {question.id}: {e}")
            return None
    
    def execute_qa_tests(self, request: QATestExecutionRequest, llm) -> QATestExecutionResponse:
        """Execute Q&A tests against the active prompt template in parallel."""
        try:
            # Get the active prompt template
            active_template = self.prompt_manager.get_active_prompt_template()
            if not active_template:
                raise ValueError("No active prompt template found")
            
            # Get questions to test
            if request.question_ids:
                questions = self.qa_manager.get_questions_by_ids(request.question_ids)
            else:
                questions = self.qa_manager.get_all_questions_list()
            
            if not questions:
                raise ValueError("No questions found to test")
            
            # Get the vector store for the specified source
            vector_store = self._get_vector_store_for_source(request.source_id)
            
            # Initialize chat generator with the active template
            chat_generator = ChatResponseGenerator(vector_store=vector_store)
            
            print(f"\n🚀 Starting parallel execution of {len(questions)} questions...")
            start_time = time.time()
            
            # Execute tests in parallel using ThreadPoolExecutor
            test_results = []
            executed_count = 0
            
            # Use ThreadPoolExecutor to run tests in parallel
            # Adjust max_workers based on your system's capabilities and API rate limits
            max_workers = min(10, len(questions))  # Limit to 10 concurrent threads
            
            with ThreadPoolExecutor(max_workers=max_workers) as executor:
                # Submit all tasks
                future_to_question = {
                    executor.submit(
                        self._execute_single_test,
                        question,
                        chat_generator,
                        active_template.instructions,
                        request.source_id,
                        llm,
                        idx + 1,
                        len(questions)
                    ): question
                    for idx, question in enumerate(questions)
                }
                
                # Collect results as they complete
                for future in as_completed(future_to_question):
                    question = future_to_question[future]
                    try:
                        result = future.result()
                        if result is not None:
                            test_results.append(result)
                            executed_count += 1
                    except Exception as e:
                        print(f"❌ Exception for question {question.id}: {e}")
            
            end_time = time.time()
            total_time = end_time - start_time
            print(f"\n✅ Parallel execution completed in {total_time:.2f} seconds")
            print(f"📊 Successfully executed {executed_count}/{len(questions)} questions")
            print(f"⚡ Average time per question: {total_time/len(questions):.2f} seconds")
            
            # Save test results to the active template
            self._save_test_results_to_template(active_template.id, test_results)
            
            # Create response
            execution_response = QATestExecutionResponse(
                template_id=active_template.id,
                template_name=active_template.name,
                source_id=request.source_id,
                total_questions=len(questions),
                executed_questions=executed_count,
                test_results=test_results,
                execution_timestamp=datetime.now(timezone.utc)
            )
            
            return execution_response
            
        except Exception as e:
            print(f"Error in test execution: {e}")
            raise e
    
    def _get_vector_store_for_source(self, source_id: str) -> VectorStore:
        """Get vector store for the specified source."""
        try:
            # Get source information from the sources collection
            source = self.db.sources.find_one({"_id": ObjectId(source_id)})
            if not source:
                raise ValueError(f"Source {source_id} not found")
            
            pinecone_index = source.get("pinecone_index")
            if not pinecone_index:
                raise ValueError(f"Source {source_id} has no pinecone_index configured")
            
            # Create vector store
            vector_store = VectorStore(
                index_name=pinecone_index,
                pinecone_client=self.pinecone_client,
            )
            
            return vector_store
            
        except Exception as e:
            print(f"Error getting vector store for source {source_id}: {e}")
            raise e
    
    def _save_test_results_to_template(self, template_id: str, test_results: List[TestResult]):
        """Save test results to the prompt template document."""
        try:
            # Convert test results to dictionaries for MongoDB storage
            test_results_data = []
            for result in test_results:
                test_results_data.append({
                    "question_id": result.question_id,
                    "actual_response": result.actual_response,
                    "timestamp": result.timestamp,
                    "source_id": result.source_id
                })
            
            # Update the template with test results
            # This will overwrite any existing test results for this template
            self.prompts_collection.update_one(
                {"_id": ObjectId(template_id)},
                {
                    "$set": {
                        "test_results": test_results_data,
                        "date_updated": datetime.now(timezone.utc)
                    }
                }
            )
            
            print(f"✅ Saved {len(test_results)} test results to template {template_id}")
            
        except Exception as e:
            print(f"Error saving test results: {e}")
            raise e
    
    def get_template_with_results(self, template_id: str) -> Optional[Dict[str, Any]]:
        """Get a prompt template with its test results and associated questions."""
        try:
            # Get the template
            template = self.prompts_collection.find_one({"_id": ObjectId(template_id)})
            if not template:
                return None
            
            # Get test results
            test_results = []
            if template.get("test_results"):
                for result_data in template["test_results"]:
                    test_results.append(TestResult(
                        question_id=result_data["question_id"],
                        actual_response=result_data["actual_response"],
                        timestamp=result_data["timestamp"],
                        source_id=result_data["source_id"]
                    ))
            
            # Get associated questions
            questions = []
            if test_results:
                question_ids = [result.question_id for result in test_results]
                questions = self.qa_manager.get_questions_by_ids(question_ids)
            
            # Build response
            template_with_results = {
                "id": str(template["_id"]),
                "name": template["name"],
                "description": template.get("description"),
                "instructions": template["instructions"],
                "is_active": template["is_active"],
                "date_created": template["date_created"],
                "date_updated": template["date_updated"],
                "created_by": template.get("created_by"),
                "test_results": test_results,
                "questions": questions
            }
            
            return template_with_results
            
        except Exception as e:
            print(f"Error getting template with results: {e}")
            return None
