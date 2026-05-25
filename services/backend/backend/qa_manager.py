import os
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from pymongo import MongoClient
from bson import ObjectId
from backend.models import QAQuestion, QAQuestionRequest, QAQuestionUpdateRequest, TestResult

class QAManager:
    """Manages Q&A questions with CRUD operations."""
    
    def __init__(self, db=None):
        """Initialize MongoDB connection for Q&A management."""
        if db is not None:
            # Use provided database connection
            self.db = db
            self.questions_collection = self.db.qa_questions
        else:
            # Create new MongoDB connection
            self.mongo_client = MongoClient(os.getenv("MONGO_CONN"))
            self.db = self.mongo_client[os.getenv("MONGO_DB_NAME", "mackinac")]
            self.questions_collection = self.db.qa_questions
    
    def create_question(self, request: QAQuestionRequest) -> QAQuestion:
        """Create a new Q&A question."""
        current_time = datetime.now(timezone.utc)
        
        question_data = {
            "question": request.question,
            "expected_answer": request.expected_answer,
            "category": request.category,
            "difficulty": request.difficulty,
            "date_created": current_time,
            "date_updated": current_time,
            "created_by": request.created_by
        }
        
        result = self.questions_collection.insert_one(question_data)
        question_data["_id"] = result.inserted_id
        
        return QAQuestion(
            id=str(result.inserted_id),
            question=question_data["question"],
            expected_answer=question_data["expected_answer"],
            category=question_data.get("category"),
            difficulty=question_data.get("difficulty"),
            date_created=question_data["date_created"],
            date_updated=question_data["date_updated"],
            created_by=question_data.get("created_by")
        )
    
    def get_all_questions(self, page: int = 1, page_size: int = 20) -> Dict[str, Any]:
        """Get all Q&A questions with pagination."""
        skip = (page - 1) * page_size
        
        # Get total count
        total_count = self.questions_collection.count_documents({})
        
        # Get paginated questions
        questions_cursor = (
            self.questions_collection.find({})
            .sort("date_created", -1)
            .skip(skip)
            .limit(page_size)
        )
        
        questions = []
        for question in questions_cursor:
            questions.append(
                QAQuestion(
                    id=str(question["_id"]),
                    question=question["question"],
                    expected_answer=question["expected_answer"],
                    category=question.get("category"),
                    difficulty=question.get("difficulty"),
                    date_created=question["date_created"],
                    date_updated=question["date_updated"],
                    created_by=question.get("created_by")
                )
            )
        
        return {
            "questions": questions,
            "total_count": total_count,
            "page": page,
            "page_size": page_size,
            "total_pages": (total_count + page_size - 1) // page_size
        }
    
    def get_question(self, question_id: str) -> Optional[QAQuestion]:
        """Get a specific Q&A question by ID."""
        try:
            question_obj_id = ObjectId(question_id)
        except Exception:
            return None
        
        question = self.questions_collection.find_one({"_id": question_obj_id})
        if not question:
            return None
        
        return QAQuestion(
            id=str(question["_id"]),
            question=question["question"],
            expected_answer=question["expected_answer"],
            category=question.get("category"),
            difficulty=question.get("difficulty"),
            date_created=question["date_created"],
            date_updated=question["date_updated"],
            created_by=question.get("created_by")
        )
    
    def update_question(self, question_id: str, request: QAQuestionUpdateRequest) -> Optional[QAQuestion]:
        """Update an existing Q&A question."""
        try:
            question_obj_id = ObjectId(question_id)
        except Exception:
            return None
        
        # Build update data
        update_data = {"date_updated": datetime.now(timezone.utc)}
        if request.question is not None:
            update_data["question"] = request.question
        if request.expected_answer is not None:
            update_data["expected_answer"] = request.expected_answer
        if request.category is not None:
            update_data["category"] = request.category
        if request.difficulty is not None:
            update_data["difficulty"] = request.difficulty
        
        # Update the question
        result = self.questions_collection.update_one(
            {"_id": question_obj_id}, 
            {"$set": update_data}
        )
        
        if result.matched_count == 0:
            return None
        
        # Get the updated question
        updated_question = self.questions_collection.find_one({"_id": question_obj_id})
        
        return QAQuestion(
            id=str(updated_question["_id"]),
            question=updated_question["question"],
            expected_answer=updated_question["expected_answer"],
            category=updated_question.get("category"),
            difficulty=updated_question.get("difficulty"),
            date_created=updated_question["date_created"],
            date_updated=updated_question["date_updated"],
            created_by=updated_question.get("created_by")
        )
    
    def delete_question(self, question_id: str) -> bool:
        """Delete a Q&A question."""
        try:
            question_obj_id = ObjectId(question_id)
        except Exception:
            return False
        
        result = self.questions_collection.delete_one({"_id": question_obj_id})
        return result.deleted_count > 0
    
    def get_questions_by_ids(self, question_ids: List[str]) -> List[QAQuestion]:
        """Get multiple questions by their IDs."""
        try:
            object_ids = [ObjectId(qid) for qid in question_ids]
        except Exception:
            return []
        
        questions_cursor = self.questions_collection.find({"_id": {"$in": object_ids}})
        
        questions = []
        for question in questions_cursor:
            questions.append(
                QAQuestion(
                    id=str(question["_id"]),
                    question=question["question"],
                    expected_answer=question["expected_answer"],
                    category=question.get("category"),
                    difficulty=question.get("difficulty"),
                    date_created=question["date_created"],
                    date_updated=question["date_updated"],
                    created_by=question.get("created_by")
                )
            )
        
        return questions
    
    def get_all_questions_list(self) -> List[QAQuestion]:
        """Get all questions as a list (for test execution)."""
        questions_cursor = self.questions_collection.find({}).sort("date_created", -1)
        
        questions = []
        for question in questions_cursor:
            questions.append(
                QAQuestion(
                    id=str(question["_id"]),
                    question=question["question"],
                    expected_answer=question["expected_answer"],
                    category=question.get("category"),
                    difficulty=question.get("difficulty"),
                    date_created=question["date_created"],
                    date_updated=question["date_updated"],
                    created_by=question.get("created_by")
                )
            )
        
        return questions
