import os
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from pymongo import MongoClient
from bson import ObjectId
from backend.models import PromptTemplate, PromptTemplateRequest, PromptTemplateUpdateRequest

# load the env
from dotenv import load_dotenv
load_dotenv()


class PromptManager:
    """Manages prompt templates with CRUD operations and activation functionality."""
    
    def __init__(self, db=None):
        """Initialize MongoDB connection for prompt management."""
        if db is not None:
            # Use provided database connection
            self.db = db
            self.prompts_collection = self.db.prompt_templates
        else:
            # Create new MongoDB connection
            self.mongo_client = MongoClient(os.getenv("MONGO_CONN"))
            self.db = self.mongo_client[os.getenv("MONGO_DB_NAME", "mackinac")]
            self.prompts_collection = self.db.prompt_templates
    
    def create_prompt_template(self, request: PromptTemplateRequest) -> PromptTemplate:
        """Create a new prompt template."""
        current_time = datetime.now(timezone.utc)
        
        # Ensure only one template can be active at a time
        if request.created_by:
            # Check if user wants to activate this template
            # For now, we'll set is_active to False by default
            # Activation will be handled separately
            pass
        
        template_data = {
            "name": request.name,
            "description": request.description,
            "instructions": request.instructions,
            "model": request.model or os.getenv("LLM_MODEL", "openai/gpt-4.1"),
            "is_active": False,  # Default to inactive
            "date_created": current_time,
            "date_updated": current_time,
            "created_by": request.created_by
        }
        
        result = self.prompts_collection.insert_one(template_data)
        template_data["_id"] = result.inserted_id
        
        return PromptTemplate(
            id=str(result.inserted_id),
            name=template_data["name"],
            description=template_data["description"],
            instructions=template_data["instructions"],
            model=template_data["model"],
            is_active=template_data["is_active"],
            date_created=template_data["date_created"],
            date_updated=template_data["date_updated"],
            created_by=template_data["created_by"]
        )
    
    def get_all_prompt_templates(self, page: int = 1, page_size: int = 20) -> Dict[str, Any]:
        """Get all prompt templates with pagination."""
        skip = (page - 1) * page_size
        
        # Get total count
        total_count = self.prompts_collection.count_documents({})
        
        # Get paginated templates
        templates_cursor = (
            self.prompts_collection.find({})
            .sort("date_created", -1)
            .skip(skip)
            .limit(page_size)
        )
        
        templates = []
        for template in templates_cursor:
            templates.append(
                PromptTemplate(
                    id=str(template["_id"]),
                    name=template["name"],
                    description=template.get("description"),
                    instructions=template["instructions"],
                    model=template.get("model") or os.getenv("LLM_MODEL", "openai/gpt-4.1"),
                    is_active=template["is_active"],
                    date_created=template["date_created"],
                    date_updated=template["date_updated"],
                    created_by=template.get("created_by")
                )
            )
        
        return {
            "templates": templates,
            "total_count": total_count,
            "page": page,
            "page_size": page_size,
            "total_pages": (total_count + page_size - 1) // page_size
        }
    
    def get_prompt_template(self, template_id: str) -> Optional[PromptTemplate]:
        """Get a specific prompt template by ID."""
        try:
            template_obj_id = ObjectId(template_id)
        except Exception:
            return None
        
        template = self.prompts_collection.find_one({"_id": template_obj_id})
        if not template:
            return None
        
        return PromptTemplate(
            id=str(template["_id"]),
            name=template["name"],
            description=template.get("description"),
            instructions=template["instructions"],
            model=template.get("model") or os.getenv("LLM_MODEL", "openai/gpt-4.1"),
            is_active=template["is_active"],
            date_created=template["date_created"],
            date_updated=template["date_updated"],
            created_by=template.get("created_by")
        )
    
    def update_prompt_template(self, template_id: str, request: PromptTemplateUpdateRequest) -> Optional[PromptTemplate]:
        """Update an existing prompt template."""
        try:
            template_obj_id = ObjectId(template_id)
        except Exception:
            return None
        
        # Build update data
        update_data = {"date_updated": datetime.now(timezone.utc)}
        if request.name is not None:
            update_data["name"] = request.name
        if request.description is not None:
            update_data["description"] = request.description
        if request.instructions is not None:
            update_data["instructions"] = request.instructions
        if request.model is not None:
            update_data["model"] = request.model
        
        # Update the template
        result = self.prompts_collection.update_one(
            {"_id": template_obj_id}, 
            {"$set": update_data}
        )
        
        if result.matched_count == 0:
            return None
        
        # Get the updated template
        updated_template = self.prompts_collection.find_one({"_id": template_obj_id})
        
        return PromptTemplate(
            id=str(updated_template["_id"]),
            name=updated_template["name"],
            description=updated_template.get("description"),
            instructions=updated_template["instructions"],
            model=updated_template.get("model") or os.getenv("LLM_MODEL", "openai/gpt-4.1"),
            is_active=updated_template["is_active"],
            date_created=updated_template["date_created"],
            date_updated=updated_template["date_updated"],
            created_by=updated_template.get("created_by")
        )
    
    def delete_prompt_template(self, template_id: str) -> bool:
        """Delete a prompt template."""
        try:
            template_obj_id = ObjectId(template_id)
        except Exception:
            return False
        
        result = self.prompts_collection.delete_one({"_id": template_obj_id})
        return result.deleted_count > 0
    
    def activate_prompt_template(self, template_id: str) -> Optional[PromptTemplate]:
        """Activate a prompt template (deactivates all others)."""
        try:
            template_obj_id = ObjectId(template_id)
        except Exception:
            return None
        
        # First, deactivate all other templates
        self.prompts_collection.update_many(
            {"_id": {"$ne": template_obj_id}},
            {"$set": {"is_active": False, "date_updated": datetime.now(timezone.utc)}}
        )
        
        # Then activate the specified template
        result = self.prompts_collection.update_one(
            {"_id": template_obj_id},
            {"$set": {"is_active": True, "date_updated": datetime.now(timezone.utc)}}
        )
        
        if result.matched_count == 0:
            return None
        
        # Get the activated template
        activated_template = self.prompts_collection.find_one({"_id": template_obj_id})
        
        return PromptTemplate(
            id=str(activated_template["_id"]),
            name=activated_template["name"],
            description=activated_template.get("description"),
            instructions=activated_template["instructions"],
            model=activated_template.get("model") or os.getenv("LLM_MODEL", "openai/gpt-4.1"),
            is_active=activated_template["is_active"],
            date_created=activated_template["date_created"],
            date_updated=activated_template["date_updated"],
            created_by=activated_template.get("created_by")
        )
    
    def get_active_prompt_template(self) -> Optional[PromptTemplate]:
        """Get the currently active prompt template."""
        
        active_template = self.prompts_collection.find_one({"is_active": True})
        if not active_template:
            return None
        
        return PromptTemplate(
            id=str(active_template["_id"]),
            name=active_template["name"],
            description=active_template.get("description"),
            instructions=active_template["instructions"],
            model=active_template.get("model") or os.getenv("LLM_MODEL", "openai/gpt-4.1"),
            is_active=active_template["is_active"],
            date_created=active_template["date_created"],
            date_updated=active_template["date_updated"],
            created_by=active_template.get("created_by")
        )
    
    def deactivate_all_templates(self) -> bool:
        """Deactivate all prompt templates."""
        result = self.prompts_collection.update_many(
            {"is_active": True},
            {"$set": {"is_active": False, "date_updated": datetime.now(timezone.utc)}}
        )
        return result.modified_count > 0
