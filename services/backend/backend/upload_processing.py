import base64
import logging
import mimetypes
import os
import re
import shutil
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import TYPE_CHECKING, Any, Dict, List, Optional

from fastapi import HTTPException, UploadFile

if TYPE_CHECKING:
    from openai import OpenAI

logger = logging.getLogger(__name__)

ALLOWED_FILE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".pdf", ".docx"}
FILE_SUMMARY_MODEL = os.getenv("FILE_SUMMARY_MODEL", "gpt-4o-mini")
FILE_IMAGE_VISION_MODEL = os.getenv("FILE_IMAGE_VISION_MODEL", "gpt-4o")
FILE_DOCX_SUMMARY_MODEL = os.getenv("FILE_DOCX_SUMMARY_MODEL", "gpt-4o-mini")
CHAT_UPLOADS_BUCKET = os.getenv("CHAT_UPLOADS_BUCKET", "chat-uploads")
CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS = int(
    os.getenv("CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS", "15552000")
)

FILE_SUMMARY_PROMPT = (
    "Provide a concise summary of the key points from the attached document. "
    "Highlight major themes, important facts, and any notable action items."
)


def _get_supabase_client(supabase_client: Optional[Any] = None) -> Optional[Any]:
    """Return Supabase client from arg or environment configuration."""
    if supabase_client is not None:
        return supabase_client

    supabase_url = os.getenv("SUPABASE_URL")
    supabase_key = os.getenv("SUPABASE_KEY")
    if not supabase_url or not supabase_key:
        return None

    try:
        from supabase import create_client

        return create_client(supabase_url, supabase_key)
    except Exception as exc:
        logger.warning("Failed to initialize Supabase client: %s", exc)
        return None


def _extract_signed_url(signed_url_response: Any) -> Optional[str]:
    """Extract signed URL from Supabase client response variants."""
    if signed_url_response is None:
        return None

    if isinstance(signed_url_response, dict):
        if isinstance(signed_url_response.get("data"), dict):
            data = signed_url_response["data"]
            for key in ("signedURL", "signedUrl", "signed_url"):
                if data.get(key):
                    return str(data[key])
        for key in ("signedURL", "signedUrl", "signed_url"):
            if signed_url_response.get(key):
                return str(signed_url_response[key])

    data_attr = getattr(signed_url_response, "data", None)
    if isinstance(data_attr, dict):
        for key in ("signedURL", "signedUrl", "signed_url"):
            if data_attr.get(key):
                return str(data_attr[key])

    return None


def _generate_signed_url_for_storage_path(
    storage_path: str,
    *,
    supabase_client: Optional[Any] = None,
    bucket_name: str = CHAT_UPLOADS_BUCKET,
    signed_url_expires_in_seconds: int = CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS,
) -> Dict[str, Optional[str]]:
    """Generate a signed URL and expiry metadata for a known storage path."""
    client = _get_supabase_client(supabase_client)
    if client is None:
        return {"reference_url": None, "expires_at": None}

    try:
        signed_url_response = client.storage.from_(bucket_name).create_signed_url(
            storage_path, signed_url_expires_in_seconds
        )
        signed_url = _extract_signed_url(signed_url_response)
        if not signed_url:
            logger.warning("Supabase signed URL response missing URL for %s", storage_path)
            return {"reference_url": None, "expires_at": None}

        expires_at = datetime.now(timezone.utc) + timedelta(
            seconds=signed_url_expires_in_seconds
        )
        return {
            "reference_url": signed_url,
            "expires_at": expires_at.isoformat(),
        }
    except Exception as exc:
        logger.warning(
            "Failed to generate signed URL for storage path '%s': %s",
            storage_path,
            exc,
        )
        return {"reference_url": None, "expires_at": None}


def persist_file_and_get_reference(
    local_file_path: str,
    *,
    user_id: str,
    conversation_id: str,
    supabase_client: Optional[Any] = None,
    bucket_name: str = CHAT_UPLOADS_BUCKET,
    signed_url_expires_in_seconds: int = CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS,
) -> Dict[str, Optional[str]]:
    """Persist a local file to Supabase Storage and return link metadata."""
    client = _get_supabase_client(supabase_client)
    if client is None:
        return {"storage_path": None, "reference_url": None, "expires_at": None}

    file_name = os.path.basename(local_file_path)
    file_ext = Path(file_name).suffix.lower()
    safe_file_name = re.sub(r"[^a-zA-Z0-9._-]", "_", Path(file_name).name)
    storage_path = f"chat/{user_id}/{conversation_id}/{uuid.uuid4().hex}_{safe_file_name}"

    try:
        with open(local_file_path, "rb") as file_handle:
            file_bytes = file_handle.read()
        if not file_bytes:
            logger.warning("Skipping empty upload file for signed URL: %s", local_file_path)
            return {"storage_path": None, "reference_url": None, "expires_at": None}

        content_type = mimetypes.types_map.get(file_ext, "application/octet-stream")
        client.storage.from_(bucket_name).upload(
            storage_path,
            file_bytes,
            {"content-type": content_type, "upsert": "true"},
        )
    except Exception as exc:
        logger.warning(
            "Failed uploading file '%s' to Supabase bucket '%s': %s",
            local_file_path,
            bucket_name,
            exc,
        )
        return {"storage_path": None, "reference_url": None, "expires_at": None}

    signed_meta = _generate_signed_url_for_storage_path(
        storage_path,
        supabase_client=client,
        bucket_name=bucket_name,
        signed_url_expires_in_seconds=signed_url_expires_in_seconds,
    )
    return {
        "storage_path": storage_path,
        "reference_url": signed_meta.get("reference_url"),
        "expires_at": signed_meta.get("expires_at"),
    }


def _is_iso_timestamp_expired(timestamp: Optional[str]) -> bool:
    if not timestamp:
        return True
    try:
        normalized = timestamp.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(normalized)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed <= datetime.now(timezone.utc)
    except Exception:
        return True


def refresh_file_context_signed_urls(
    file_context: str,
    *,
    supabase_client: Optional[Any] = None,
    bucket_name: str = CHAT_UPLOADS_BUCKET,
    signed_url_expires_in_seconds: int = CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS,
) -> str:
    """
    Refresh signed URLs embedded in file_context when they are missing or expired.
    """
    if not file_context or "**Storage Path:**" not in file_context:
        return file_context

    client = _get_supabase_client(supabase_client)
    if client is None:
        return file_context

    pattern = re.compile(
        r"\*\*Storage Path:\*\*\s*(?P<storage_path>[^\n]+)\n"
        r"(?:\*\*Signed URL Expires At:\*\*\s*(?P<expires_at>[^\n]+)\n)?"
        r"(?:\*\*Reference URL:\*\*\s*(?P<reference_url>[^\n]+)\n)?"
    )

    def _replace(match: re.Match[str]) -> str:
        storage_path = match.group("storage_path").strip()
        expires_at = (match.group("expires_at") or "").strip()
        existing_url = (match.group("reference_url") or "").strip()

        if existing_url and not _is_iso_timestamp_expired(expires_at):
            return match.group(0)

        refreshed = _generate_signed_url_for_storage_path(
            storage_path,
            supabase_client=client,
            bucket_name=bucket_name,
            signed_url_expires_in_seconds=signed_url_expires_in_seconds,
        )
        refreshed_url = refreshed.get("reference_url")
        refreshed_expires_at = refreshed.get("expires_at")
        if not refreshed_url or not refreshed_expires_at:
            return match.group(0)

        return (
            f"**Storage Path:** {storage_path}\n"
            f"**Signed URL Expires At:** {refreshed_expires_at}\n"
            f"**Reference URL:** {refreshed_url}\n"
        )

    return pattern.sub(_replace, file_context)


def save_uploaded_files(user_id: str, files: List[UploadFile]) -> List[str]:
    """Save uploaded files to temp_files directory with user_id + filename convention."""
    # Create temp_files directory if it doesn't exist
    temp_dir = Path("temp_files")
    temp_dir.mkdir(exist_ok=True)

    saved_file_paths = []

    for file in files:
        # Check file extension
        file_extension = Path(file.filename).suffix.lower()
        if file_extension not in ALLOWED_FILE_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"File type {file_extension} not allowed. Allowed types: png, jpg, jpeg, pdf, docx",
            )

        # Create filename with user_id prefix
        original_filename = file.filename
        new_filename = f"{user_id}_{original_filename}"
        file_path = temp_dir / new_filename

        # Save file
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        saved_file_paths.append(str(file_path))
        print(f"Saved file: {file_path}")

    return saved_file_paths


def summarize_file_bytes_with_openai(
    client: "OpenAI",
    file_name: str,
    file_extension: str,
    file_bytes: bytes,
    model: str,
) -> Dict[str, str]:
    """
    Upload file bytes to OpenAI Files API and request a summary via Responses API.

    Returns a dictionary containing the original file name, uploaded OpenAI file ID,
    model used for summarization, and generated summary text.
    """
    temp_file_path: Optional[str] = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=file_extension) as temp:
            temp.write(file_bytes)
            temp_file_path = temp.name

        with open(temp_file_path, "rb") as upload_handle:
            uploaded_file = client.files.create(
                file=upload_handle,
                purpose="user_data",
            )

        response = client.responses.create(
            model=model,
            input=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "input_text",
                            "text": FILE_SUMMARY_PROMPT,
                        },
                        {
                            "type": "input_file",
                            "file_id": uploaded_file.id,
                        },
                    ],
                }
            ],
        )

        summary = (getattr(response, "output_text", None) or "").strip()
        if not summary:
            summary_parts: List[str] = []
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

        return {
            "file_name": file_name,
            "file_id": uploaded_file.id,
            "model": model,
            "summary": summary,
        }
    finally:
        if temp_file_path and os.path.exists(temp_file_path):
            try:
                os.remove(temp_file_path)
            except OSError as remove_error:
                logger.warning(
                    "Unable to delete temporary file %s: %s",
                    temp_file_path,
                    remove_error,
                )


def encode_image(image_path: str) -> str:
    """Encode image file to base64 string."""
    with open(image_path, "rb") as image_file:
        return base64.b64encode(image_file.read()).decode("utf-8")


def process_image_with_openai(image_path: str, filename: str) -> str:
    """Process image with OpenAI vision API and return description."""
    from openai import OpenAI

    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

    try:
        # Encode image to base64
        base64_image = encode_image(image_path)

        # Determine image type
        file_extension = os.path.splitext(image_path)[1].lower()
        if file_extension == ".png":
            image_type = "image/png"
        elif file_extension in [".jpg", ".jpeg"]:
            image_type = "image/jpeg"
        else:
            image_type = "image/jpeg"  # Default fallback

        # Call OpenAI vision API
        response = client.chat.completions.create(
            model=FILE_IMAGE_VISION_MODEL,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "text",
                            "text": "Please describe this image in detail. List all visible text, labels, and URLs found throughout the image, including any fine print or footnotes at the bottom.",
                        },
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:{image_type};base64,{base64_image}"
                            },
                        },
                    ],
                }
            ],
            max_tokens=1000,
        )

        description = response.choices[0].message.content
        return (
            f"**File: {filename}**\n"
            f"**Type: Image**\n"
            f"**Description:** {description}\n"
        )

    except Exception as e:
        print(f"Error processing image {filename}: {e}")
        return (
            f"**File: {filename}**\n"
            f"**Type: Image**\n"
            f"**Error:** Could not process image - {str(e)}\n"
        )


def process_pdf_with_openai(pdf_path: str, filename: str) -> str:
    """Process PDF file by uploading it to OpenAI and returning a summary."""
    from openai import OpenAI

    openai_api_key = os.getenv("OPENAI_API_KEY")
    if not openai_api_key:
        logger.error(
            "OPENAI_API_KEY is not configured; cannot summarize PDF '%s'.", filename
        )
        return (
            f"**File: {filename}**\n"
            f"**Type: PDF Document**\n"
            f"**Error:** Cannot summarize PDF because OpenAI API key is not configured on the server.\n"
        )

    model = FILE_SUMMARY_MODEL
    client = OpenAI(api_key=openai_api_key)

    try:
        with open(pdf_path, "rb") as pdf_file:
            pdf_bytes = pdf_file.read()

        if not pdf_bytes:
            return (
                f"**File: {filename}**\n"
                f"**Type: PDF Document**\n"
                f"**Error:** PDF file is empty and cannot be summarized.\n"
            )

        summary_result = summarize_file_bytes_with_openai(
            client=client,
            file_name=filename,
            file_extension=".pdf",
            file_bytes=pdf_bytes,
            model=model,
        )

        return (
            f"**File: {summary_result['file_name']}**\n"
            f"**Type: PDF Document**\n"
            f"**OpenAI File ID:** {summary_result['file_id']}\n"
            f"**Summary:** {summary_result['summary']}\n"
        )
    except Exception as exc:
        logger.exception("Error processing PDF %s: %s", filename, exc)
        return (
            f"**File: {filename}**\n"
            f"**Type: PDF Document**\n"
            f"**Error:** Could not process PDF - {exc}\n"
        )


def process_docx_with_openai(docx_path: str, filename: str) -> str:
    """Process DOCX file by extracting text content and summarizing with OpenAI."""
    from openai import OpenAI
    from docx import Document

    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

    try:
        # Extract text from DOCX
        doc = Document(docx_path)
        docx_text = ""

        # Extract text from all paragraphs
        for paragraph in doc.paragraphs:
            if paragraph.text.strip():
                docx_text += paragraph.text + "\n"

        # Extract text from tables
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        docx_text += cell.text + " "
                docx_text += "\n"

        if not docx_text.strip():
            return (
                f"**File: {filename}**\n"
                f"**Type: DOCX Document**\n"
                f"**Note:** DOCX file uploaded but no text content could be extracted. "
                f"File size: {os.path.getsize(docx_path)} bytes\n"
            )

        print(f"DOCX text:\n {docx_text}")

        # If DOCX text is too long, summarize it with OpenAI
        if len(docx_text) > 8000:  # Limit to avoid token limits
            print(
                f"DOCX text is long ({len(docx_text)} chars), summarizing with OpenAI..."
            )

            # Summarize the DOCX content
            summary_response = client.chat.completions.create(
                model=FILE_DOCX_SUMMARY_MODEL,
                messages=[
                    {
                        "role": "system",
                        "content": "You are a helpful assistant that summarizes DOCX documents. Provide a clear, concise summary of the main content, key points, and important details from the document.",
                    },
                    {
                        "role": "user",
                        "content": f"Please summarize the following DOCX content:\n\n{docx_text[:8000]}",  # Limit to 8000 chars to stay within token limits
                    },
                ],
                max_tokens=1000,
            )

            summary = summary_response.choices[0].message.content
            return (
                f"**File: {filename}**\n"
                f"**Type: DOCX Document**\n"
                f"**Content Summary:** {summary}\n"
                f"**Original Text Length:** {len(docx_text)} characters\n"
            )
        else:
            # If DOCX text is short enough, include it directly
            return (
                f"**File: {filename}**\n"
                f"**Type: DOCX Document**\n"
                f"**Content:**\n{docx_text}\n"
            )

    except Exception as e:
        print(f"Error processing DOCX {filename}: {e}")
        error_msg = str(e)
        return (
            f"**File: {filename}**\n"
            f"**Type: DOCX Document**\n"
            f"**Error:** Could not process DOCX - {error_msg}\n"
        )


def process_document_with_openai(file_path: str, filename: str) -> str:
    """
    Process any document file (PDF, DOC, DOCX, TXT, MD, CSV, XLS, XLSX) using OpenAI's Files API.
    Returns a formatted summary of the document content.
    """
    from openai import OpenAI

    openai_api_key = os.getenv("OPENAI_API_KEY")
    if not openai_api_key:
        logger.error(
            "OPENAI_API_KEY is not configured; cannot process document '%s'.", filename
        )
        return (
            f"**File: {filename}**\n"
            f"**Type: Document**\n"
            f"**Error:** Cannot process document because OpenAI API key is not configured.\n"
        )

    # Determine file extension
    file_extension = os.path.splitext(file_path)[1].lower()

    # Map extension to readable type
    type_mapping = {
        ".pdf": "PDF Document",
        ".doc": "Word Document",
        ".docx": "Word Document",
        ".txt": "Text File",
        ".md": "Markdown File",
        ".csv": "CSV Spreadsheet",
        ".xls": "Excel Spreadsheet",
        ".xlsx": "Excel Spreadsheet",
    }
    file_type = type_mapping.get(file_extension, "Document")

    model = FILE_SUMMARY_MODEL
    client = OpenAI(api_key=openai_api_key)

    try:
        with open(file_path, "rb") as file_handle:
            file_bytes = file_handle.read()

        if not file_bytes:
            return (
                f"**File: {filename}**\n"
                f"**Type: {file_type}**\n"
                f"**Error:** File is empty and cannot be processed.\n"
            )

        summary_result = summarize_file_bytes_with_openai(
            client=client,
            file_name=filename,
            file_extension=file_extension,
            file_bytes=file_bytes,
            model=model,
        )

        return (
            f"**File: {summary_result['file_name']}**\n"
            f"**Type: {file_type}**\n"
            f"**OpenAI File ID:** {summary_result['file_id']}\n"
            f"**Summary:** {summary_result['summary']}\n"
        )
    except Exception as exc:
        # If file is DOCX, attempt direct text extraction fallback
        if file_extension == ".docx":
            return process_docx_with_openai(file_path, filename)
        logger.exception("Error processing document %s: %s", filename, exc)
        return (
            f"**File: {filename}**\n"
            f"**Type: {file_type}**\n"
            f"**Error:** Could not process document - {exc}\n"
        )


def process_uploaded_files(
    file_paths: List[str],
    *,
    user_id: Optional[str] = None,
    conversation_id: Optional[str] = None,
    supabase_client: Optional[Any] = None,
    bucket_name: str = CHAT_UPLOADS_BUCKET,
    signed_url_expires_in_seconds: int = CHAT_UPLOAD_SIGNED_URL_EXPIRES_IN_SECONDS,
) -> str:
    """Process all uploaded files and return combined context."""
    if not file_paths:
        return ""

    file_contexts = []

    for file_path in file_paths:
        filename = os.path.basename(file_path)
        file_extension = os.path.splitext(file_path)[1].lower()
        reference_meta = {"storage_path": None, "reference_url": None, "expires_at": None}

        print(f"Processing file: {filename}")

        if user_id and conversation_id:
            reference_meta = persist_file_and_get_reference(
                file_path,
                user_id=user_id,
                conversation_id=conversation_id,
                supabase_client=supabase_client,
                bucket_name=bucket_name,
                signed_url_expires_in_seconds=signed_url_expires_in_seconds,
            )

        if file_extension in [".png", ".jpg", ".jpeg"]:
            # Process image files with vision API
            context = process_image_with_openai(file_path, filename)
            file_contexts.append(context)
        elif file_extension in [
            ".pdf",
            ".doc",
            ".docx",
            ".txt",
            ".md",
            ".csv",
            ".xls",
            ".xlsx",
        ]:
            # Process all document types with OpenAI Files API
            context = process_document_with_openai(file_path, filename)
            file_contexts.append(context)
        else:
            # Unknown file type
            file_contexts.append(
                f"**File: {filename}**\n**Type: Unknown**\n**Note:** File type not supported for processing\n"
            )
            continue

        if reference_meta.get("storage_path"):
            context += f"**Storage Path:** {reference_meta['storage_path']}\n"
        if reference_meta.get("expires_at"):
            context += f"**Signed URL Expires At:** {reference_meta['expires_at']}\n"
        if reference_meta.get("reference_url"):
            context += f"**Reference URL:** {reference_meta['reference_url']}\n"

        file_contexts[-1] = context

    # Combine all file contexts
    combined_context = "\n".join(file_contexts)
    return f"\n\n**UPLOADED FILES CONTEXT:**\n{combined_context}\n"
