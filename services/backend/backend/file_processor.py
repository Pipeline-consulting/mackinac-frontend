import os
import io
import re
import logging
import PyPDF2
import docx
from openai import OpenAI
from supabase import create_client, Client
from typing import Optional

logger = logging.getLogger(__name__)

class FileProcessor:
    def __init__(self):
        self.supabase_url = os.getenv("SUPABASE_URL")
        self.supabase_key = os.getenv("SUPABASE_KEY")
        self.openai_api_key = os.getenv("OPENAI_API_KEY")
        
        if not self.supabase_url or not self.supabase_key:
            raise ValueError("Supabase credentials missing in environment")
        
        self.supabase: Client = create_client(self.supabase_url, self.supabase_key)
        self.openai = OpenAI(api_key=self.openai_api_key)

    def extract_text_from_pdf(self, file_bytes: bytes) -> str:
        try:
            reader = PyPDF2.PdfReader(io.BytesIO(file_bytes))
            text = ""
            for page in reader.pages:
                text += page.extract_text() + "\n"
            return text
        except Exception as e:
            logger.error(f"Error extracting PDF text: {e}")
            return ""

    def extract_text_from_docx(self, file_bytes: bytes) -> str:
        try:
            doc = docx.Document(io.BytesIO(file_bytes))
            text = ""
            for para in doc.paragraphs:
                text += para.text + "\n"
            return text
        except Exception as e:
            logger.error(f"Error extracting DOCX text: {e}")
            return ""

    def extract_text_from_md(self, file_bytes: bytes) -> str:
        try:
            return file_bytes.decode("utf-8")
        except Exception as e:
            logger.error(f"Error extracting MD text: {e}")
            return ""

    def extract_text_from_excel(self, file_bytes: bytes) -> str:
        """Extract text from Excel files (.xls, .xlsx) including all sheets/tabs"""
        try:
            import pandas as pd
            # Try reading all sheets with sheet_name=None
            try:
                sheets_dict = pd.read_excel(io.BytesIO(file_bytes), engine='openpyxl', sheet_name=None)
            except Exception:
                # Fallback to xlrd for older .xls files
                sheets_dict = pd.read_excel(io.BytesIO(file_bytes), engine='xlrd', sheet_name=None)
            
            # Combine all sheets into a single text block using CSV format (more compact than to_string)
            all_text = []
            for sheet_name, df in sheets_dict.items():
                all_text.append(f"--- Sheet: {sheet_name} ---")
                # Using CSV format is much more compact than padded strings
                all_text.append(df.to_csv(index=False))
                all_text.append("\n")
            
            return "\n".join(all_text)
        except Exception as e:
            logger.error(f"Error extracting Excel text: {e}")
            return ""

    def extract_text_from_csv(self, file_bytes: bytes) -> str:
        """Extract text from CSV files"""
        try:
            import pandas as pd
            df = pd.read_csv(io.BytesIO(file_bytes))
            return df.to_csv(index=False)
        except Exception as e:
            logger.error(f"Error extracting CSV text: {e}")
            return ""

    def clean_text_with_ai(self, raw_text: str) -> str:
        if not raw_text.strip():
            return ""
        
        # Chunk size for each "bucket" (approx 40k-50k tokens)
        chunk_size = 200000
        # Maximum chunks to process (limit to 20 chunks = 4M characters to prevent timeouts)
        max_chunks = 20
        
        # Split raw text into chunks
        chunks = [raw_text[i:i + chunk_size] for i in range(0, len(raw_text), chunk_size)]
        num_chunks = min(len(chunks), max_chunks)
        
        logger.info(f"Chunking document into {len(chunks)} buckets. Processing top {num_chunks} buckets.")
        
        cleaned_chunks = []
        for i in range(num_chunks):
            chunk = chunks[i]
            logger.info(f"Processing bucket {i+1}/{num_chunks} ({len(chunk)} characters)...")
            
            try:
                response = self.openai.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[
                        {"role": "system", "content": "You are a professional research assistant. Your task is to clean up data extracted from documents. Remove excessive whitespace and fix extraction artifacts while preserving core content. Return ONLY the cleaned text."},
                        {"role": "user", "content": f"Please clean this segment of the document:\n\n{chunk}"}
                    ],
                    temperature=0.3
                )
                cleaned = response.choices[0].message.content
                cleaned_chunks.append(cleaned)
            except Exception as e:
                logger.error(f"Error cleaning bucket {i+1}: {e}")
                cleaned_chunks.append(chunk) # Fallback to raw for this chunk
        
        final_text = "\n\n".join(cleaned_chunks)
        # Sanitize for Postgres
        final_text = final_text.replace('\x00', '')
        
        logger.info(f"AI chunked processing completed. Final length: {len(final_text)} characters.")
        return final_text

    def process_file(self, bucket_name: str, storage_path: str, file_type: str) -> Optional[str]:
        """
        Process a file from Supabase Storage.
        - PDF, TXT, MD, JSON, XML, HTML: Upload directly to OpenAI Files API
        - XLSX, XLS, CSV, DOCX, DOC: Extract text first, then clean with AI
        """
        try:
            # 1. Download file from Supabase Storage
            res = self.supabase.storage.from_(bucket_name).download(storage_path)
            
            # 2. Determine file extension from storage path
            file_extension = os.path.splitext(storage_path)[1].lower()
            
            # 3. Route based on file type
            # OpenAI Responses API currently only supports .pdf reliably for file inputs
            if file_extension == '.pdf':
                # Use OpenAI Files API directly
                logger.info(f"Processing {file_extension} with OpenAI Files API: {storage_path}")
                
                import tempfile
                temp_file_path = None
                try:
                    # Create temporary file
                    with tempfile.NamedTemporaryFile(delete=False, suffix=file_extension) as temp:
                        temp.write(res)
                        temp_file_path = temp.name
                    
                    # Upload to OpenAI and get summary
                    with open(temp_file_path, "rb") as upload_handle:
                        uploaded_file = self.openai.files.create(
                            file=upload_handle,
                            purpose="user_data",
                        )
                    
                    # Get summary using Responses API
                    response = self.openai.responses.create(
                        model=os.getenv("FILE_SUMMARY_MODEL", "gpt-4o-mini"),
                        input=[
                            {
                                "role": "user",
                                "content": [
                                    {
                                        "type": "input_text",
                                        "text": "Provide a detailed summary of the key points from the attached document. Extract all important information, data, and insights.",
                                    },
                                    {
                                        "type": "input_file",
                                        "file_id": uploaded_file.id,
                                    },
                                ],
                            }
                        ],
                    )
                    
                    # Extract summary from response
                    summary = (getattr(response, "output_text", None) or "").strip()
                    if not summary:
                        summary_parts = []
                        response_outputs = getattr(response, "output", []) or []
                        for output_item in response_outputs:
                            if getattr(output_item, "type", None) == "output_text":
                                text_blocks = getattr(output_item, "text", []) or []
                                for block in text_blocks:
                                    block_text = getattr(block, "text", None)
                                    if block_text:
                                        summary_parts.append(block_text)
                        summary = "\n".join(part for part in summary_parts if part).strip()
                    
                    if not summary:
                        summary = "No summary could be generated from the uploaded file."
                    
                    logger.info(f"OpenAI file processing completed. Summary length: {len(summary)} characters.")
                    return summary
                    
                finally:
                    # Clean up temporary file
                    if temp_file_path and os.path.exists(temp_file_path):
                        try:
                            os.remove(temp_file_path)
                        except OSError as remove_error:
                            logger.warning(f"Unable to delete temporary file {temp_file_path}: {remove_error}")
                
            elif file_extension in ['.xlsx', '.xls']:
                # Extract Excel content, then clean with AI
                logger.info(f"Extracting Excel content: {storage_path}")
                raw_text = self.extract_text_from_excel(res)
                if raw_text:
                    cleaned_text = self.clean_text_with_ai(raw_text)
                    return cleaned_text
                return None
                    
            elif file_extension == '.csv':
                # Extract CSV content, then clean with AI
                logger.info(f"Extracting CSV content: {storage_path}")
                raw_text = self.extract_text_from_csv(res)
                if raw_text:
                    cleaned_text = self.clean_text_with_ai(raw_text)
                    return cleaned_text
                return None
                    
            elif file_extension in ['.docx', '.doc']:
                # Extract DOCX content, then clean with AI
                logger.info(f"Extracting Word document content: {storage_path}")
                raw_text = self.extract_text_from_docx(res)
                if raw_text:
                    cleaned_text = self.clean_text_with_ai(raw_text)
                    return cleaned_text
                return None

            elif file_extension in ['.txt', '.md', '.json', '.xml', '.html']:
                # Extract text content, then clean with AI
                logger.info(f"Extracting text-based content: {storage_path}")
                raw_text = self.extract_text_from_md(res) # Use MD extractor (simple utf-8 decode)
                if raw_text:
                    cleaned_text = self.clean_text_with_ai(raw_text)
                    return cleaned_text
                return None
            else:
                logger.warning(f"Unsupported file type: {file_type}")
                return None
                
        except Exception as e:
            logger.error(f"Failed to process file {storage_path}: {e}")
            return None
