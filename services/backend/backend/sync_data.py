import argparse
import os
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from bson import ObjectId
from dotenv import load_dotenv
from pinecone import Pinecone
from pymongo import MongoClient


# Ensure project root is importable when running this file directly.
PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in os.sys.path:
    os.sys.path.insert(0, str(PROJECT_ROOT))

from utils import clean_pdf_html, clean_text_for_indexing
from vector_store import VectorStore


ADMIN_CODE_SOURCE = "michigan_admin_code"
MCL_SOURCE = "michigan_compiled_laws"
ADMIN_DISPLAY_SOURCE = "Michigan Administrative Code"
MCL_DISPLAY_SOURCE = "Michigan Compiled Laws"
ADMIN_SOURCE_ID = ObjectId("688a720cd2adcbdc6c76d1ef")
MCL_SOURCE_ID = ObjectId("688a720bd2adcbdc6c76d1ee")
PINECONE_INDEX_NAME = "test-index"


def _build_clients() -> Tuple[Any, Any, VectorStore]:
    load_dotenv()
    mongo_client = MongoClient(os.getenv("MONGO_CONN"))
    db = mongo_client[os.getenv("MONGO_DB_NAME")]

    pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))
    store = VectorStore(
        index_name=PINECONE_INDEX_NAME,
        embed_model="text-embedding-3-large",
        pinecone_client=pc,
    )
    return mongo_client, db, store


def _normalize_html(value: Any) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        value = str(value)
    return value.strip().lower().replace("\n", "")


def _latest_run_docs(db: Any, source: str, extra_filter: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    latest_doc = db.raw_scrapped_data.find_one({"source": source}, sort=[("_id", -1)])
    if not latest_doc:
        return []

    query: Dict[str, Any] = {"source": source, "run_id": latest_doc["run_id"]}
    if extra_filter:
        query.update(extra_filter)

    return list(db.raw_scrapped_data.find(query))


def _sync_mac_doc_to_pinecone(store: VectorStore, doc: Dict[str, Any]) -> None:
    html_content = doc.get("html_content", {})
    text_content = html_content.get("text_content", "") if isinstance(html_content, dict) else ""

    content = f"Source: {doc.get('source', '')}\n"
    content += f"Department: {doc.get('department', '')}\n"
    content += f"Bureau: {doc.get('bureau', '')}\n"
    content += f"Title: {doc.get('title', '')}\n"
    content += f"Content: {text_content}\n"
    content += f"Start: {doc.get('start', '')}\n"
    content += f"End: {doc.get('end', '')}\n"

    chunks = []
    if len(content) > 5000:
        raw_chunks = [content[i : i + 5000] for i in range(0, len(content), 5000)]
        for i, chunk in enumerate(raw_chunks):
            chunks.append(
                {
                    "id": f"{doc['_id']}_chunk_{i}",
                    "mongo_id": str(doc["_id"]),
                    "content": chunk,
                }
            )
    else:
        chunks.append({"id": str(doc["_id"]), "mongo_id": str(doc["_id"]), "content": content})

    store.upsert_documents(chunks)


def _sync_mcl_doc_to_pinecone(store: VectorStore, doc: Dict[str, Any]) -> None:
    table_row = doc.get("table_row", {})
    content = f"Document Type: {table_row.get('type', '')}\n"
    content += f"Document Name: {table_row.get('document', '')}\n"
    content += f"Section Number: {doc.get('section_number', '')}\n"
    content += f"Chapter: {doc.get('chapter', '')}\n"
    content += f"Title: {doc.get('title', '')}\n"
    content += f"Content: {doc.get('content', '')}\n"
    content += f"Source: {doc.get('source', '')}\n"

    act_info = doc.get("act_info", {})
    if act_info:
        content += f"Act Document: {act_info.get('act_document', '')}\n"
        content += f"Act Type: {act_info.get('act_type', '')}\n"
        content += f"Act Description: {act_info.get('act_description', '')}\n"

    division_info = doc.get("division_info", {})
    if division_info:
        content += f"Division: {division_info.get('division_document', '')}\n"
        content += f"Division Description: {division_info.get('division_description', '')}\n"

    chunks = []
    if len(content) > 5000:
        raw_chunks = [content[i : i + 5000] for i in range(0, len(content), 5000)]
        for i, chunk in enumerate(raw_chunks):
            chunks.append(
                {
                    "id": f"{doc['_id']}_chunk_{i}",
                    "mongo_id": str(doc["_id"]),
                    "content": chunk,
                }
            )
    else:
        chunks.append({"id": str(doc["_id"]), "mongo_id": str(doc["_id"]), "content": content})

    store.upsert_documents(chunks)


def sync_admin_codes(db: Any, store: VectorStore, dry_run: bool, department: Optional[str]) -> None:
    extra_filter = {"department": department} if department else None
    raw_docs = _latest_run_docs(db, ADMIN_CODE_SOURCE, extra_filter=extra_filter)
    print(f"Fetched {len(raw_docs)} raw admin-code docs from latest run")
    if not raw_docs:
        return

    admin_docs: List[Dict[str, Any]] = []
    for raw_doc in raw_docs:
        for admin_code in raw_doc.get("admin_codes", []):
            temp_doc = {
                "source": ADMIN_DISPLAY_SOURCE,
                "source_id": ADMIN_SOURCE_ID,
                "department": raw_doc.get("department", ""),
                "created_at": datetime.now(),
                "updated_at": datetime.now(),
            }
            temp_doc.update(admin_code)

            html_payload = temp_doc.get("html_content", {})
            html_raw = html_payload.get("html_content", "") if isinstance(html_payload, dict) else ""
            text_raw = html_payload.get("text_content", "") if isinstance(html_payload, dict) else ""
            cleaned_html = clean_pdf_html(html_raw)
            cleaned_text = clean_text_for_indexing(text_raw)
            if isinstance(temp_doc.get("html_content"), dict):
                temp_doc["html_content"]["html_content"] = cleaned_html
                temp_doc["html_content"]["text_content"] = cleaned_text

            temp_doc.pop("_id", None)
            admin_docs.append(temp_doc)

    existing_docs = list(db.mackinac_research_docs.find({"source": ADMIN_DISPLAY_SOURCE}))
    existing_docs_dict = {
        f"{doc.get('department', '')}+{doc.get('bureau', '')}+{doc.get('title', '')}": doc
        for doc in existing_docs
    }

    num_updated = 0
    num_inserted = 0
    num_skipped = 0

    for doc in admin_docs:
        key = f"{doc.get('department', '')}+{doc.get('bureau', '')}+{doc.get('title', '')}"
        existing_doc = existing_docs_dict.get(key)

        if existing_doc:
            old_html = _normalize_html(existing_doc.get("html_content", {}).get("html_content", ""))
            new_html = _normalize_html(doc.get("html_content", {}).get("html_content", ""))
            if old_html == new_html:
                num_skipped += 1
                continue

            if dry_run:
                num_updated += 1
                continue

            db.mackinac_research_docs.update_one({"_id": existing_doc["_id"]}, {"$set": doc})
            saved = db.mackinac_research_docs.find_one({"_id": existing_doc["_id"]})
            if saved:
                _sync_mac_doc_to_pinecone(store, saved)
            num_updated += 1
        else:
            if dry_run:
                num_inserted += 1
                continue

            result = db.mackinac_research_docs.insert_one(doc)
            saved = db.mackinac_research_docs.find_one({"_id": result.inserted_id})
            if saved:
                _sync_mac_doc_to_pinecone(store, saved)
            num_inserted += 1

    print(f"Admin docs updated: {num_updated}")
    print(f"Admin docs inserted: {num_inserted}")
    print(f"Admin docs skipped (no change): {num_skipped}")


def sync_mcl(db: Any, store: VectorStore, dry_run: bool) -> None:
    new_docs = _latest_run_docs(db, MCL_SOURCE)
    print(f"Fetched {len(new_docs)} raw MCL docs from latest run")
    if not new_docs:
        return

    prepared_docs: List[Dict[str, Any]] = []
    for doc in new_docs:
        table_row = doc.get("table_row", {})
        description = table_row.get("description", "")
        section_number = doc.get("section_number", "")

        doc["title"] = f"{section_number} {description}".strip()
        doc["source"] = MCL_DISPLAY_SOURCE
        doc["source_id"] = MCL_SOURCE_ID
        doc["html_content"] = str(doc.get("html_content", "")).replace("\n", "")
        doc["created_at"] = doc.get("created_at", datetime.now())
        doc["updated_at"] = datetime.now()
        doc.pop("_id", None)
        prepared_docs.append(doc)

    existing_docs = list(db.mackinac_research_docs.find({"source": MCL_DISPLAY_SOURCE}))
    existing_docs_dict = {
        (
            doc.get("section_number", "")
            + doc.get("title", "")
            + doc.get("table_row", {}).get("document", "")
        ): doc
        for doc in existing_docs
    }

    num_updated = 0
    num_inserted = 0
    num_skipped = 0

    for doc in prepared_docs:
        key = (
            doc.get("section_number", "")
            + doc.get("title", "")
            + doc.get("table_row", {}).get("document", "")
        )
        existing_doc = existing_docs_dict.get(key)

        if existing_doc:
            old_html = _normalize_html(existing_doc.get("html_content", ""))
            new_html = _normalize_html(doc.get("html_content", ""))
            if old_html == new_html:
                num_skipped += 1
                continue

            if dry_run:
                num_updated += 1
                continue

            db.mackinac_research_docs.update_one({"_id": existing_doc["_id"]}, {"$set": doc})
            saved = db.mackinac_research_docs.find_one({"_id": existing_doc["_id"]})
            if saved:
                _sync_mcl_doc_to_pinecone(store, saved)
            num_updated += 1
        else:
            if dry_run:
                num_inserted += 1
                continue

            result = db.mackinac_research_docs.insert_one(doc)
            saved = db.mackinac_research_docs.find_one({"_id": result.inserted_id})
            if saved:
                _sync_mcl_doc_to_pinecone(store, saved)
            num_inserted += 1

    print(f"MCL docs updated: {num_updated}")
    print(f"MCL docs inserted: {num_inserted}")
    print(f"MCL docs skipped (no change): {num_skipped}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Sync latest MAC/MCL run into mackinac_research_docs.")
    parser.add_argument(
        "--target",
        choices=["admin", "mcl", "all"],
        default="all",
        help="Which dataset to sync.",
    )
    parser.add_argument(
        "--admin-department",
        default=None,
        help="Optional department filter for admin-code sync.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Compute stats without writing to MongoDB/Pinecone.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    mongo_client, db, store = _build_clients()
    try:
        if args.target in ("admin", "all"):
            sync_admin_codes(db, store, dry_run=args.dry_run, department=args.admin_department)
        if args.target in ("mcl", "all"):
            sync_mcl(db, store, dry_run=args.dry_run)
    finally:
        mongo_client.close()


if __name__ == "__main__":
    main()
