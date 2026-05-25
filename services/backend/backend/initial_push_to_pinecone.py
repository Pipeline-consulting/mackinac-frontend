import os
import json
import uuid
import time
from dotenv import load_dotenv
from vector_store import VectorStore
from pinecone import Pinecone
from datetime import datetime

from pymongo import MongoClient

# Load environment variables
load_dotenv()

# connect to mongo db
client = MongoClient(os.getenv("MONGO_CONN"))
db = client[os.getenv("MONGO_DB_NAME")]


# 1. Instantiate
PINECONE_INDEX_NAME = "test-index"
pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))
store = VectorStore(
    index_name=PINECONE_INDEX_NAME,
    embed_model="openai/text-embedding-3-large",
    pinecone_client=pc,
)


def _sync_mac_doc_to_pinecone(_doc):
    _content = f"Source: {_doc['source']}\n"
    _content += f"Department: {_doc['department']}\n"
    _content += f"Bureau: {_doc['bureau']}\n"
    _content += f"Title: {_doc['title']}\n"
    _content += f"Content: {_doc['html_content']['text_content']}\n"
    _content += f"Start: {_doc['start']}\n"
    _content += f"End: {_doc['end']}\n"

    _doc_chunks = []
    if len(_content) > 5000:
        # Split into chunks of 8192 characters
        chunks = [_content[i : i + 5000] for i in range(0, len(_content), 5000)]
        for i, chunk in enumerate(chunks):
            _doc_chunks.append(
                {
                    "id": str(_doc["_id"]) + f"_chunk_{i}",
                    "mongo_id": str(_doc["_id"]),
                    "content": chunk,
                }
            )
    else:
        _doc_chunks.append(
            {"id": str(_doc["_id"]), "mongo_id": str(_doc["_id"]), "content": _content}
        )
    store.upsert_documents(_doc_chunks)


def _sync_mcl_to_pinecone(_doc):
    _content = f"Document Type: {_doc['table_row']['type']}\n"
    _content += f"Document Name: {_doc['table_row']['document']}\n"
    _content += f"Section Number: {_doc['section_number']}\n"
    _content += f"Chapter: {_doc['chapter']}\n"
    _content += f"Title: {_doc['title']}\n"
    _content += f"Content: {_doc['content']}\n"
    _content += f"Source: {_doc['source']}\n"
    if "act_info" in _doc:
        _content += f"Act Document: {_doc['act_info'].get('act_document', '')}\n"
        _content += f"Act Type: {_doc['act_info'].get('act_type', '')}\n"
        _content += f"Act Description: {_doc['act_info'].get('act_description', '')}\n"
    # Add division info if available
    if "division_info" in _doc:
        _content += f"Division: {_doc['division_info'].get('division_document', '')}\n"
        _content += f"Division Description: {_doc['division_info'].get('division_description', '')}\n"

    _doc_chunks = []
    if len(_content) > 5000:
        # Split into chunks of 8192 characters
        chunks = [_content[i : i + 5000] for i in range(0, len(_content), 5000)]
        for i, chunk in enumerate(chunks):
            _doc_chunks.append(
                {
                    "id": str(_doc["_id"]) + f"_chunk_{i}",
                    "mongo_id": str(_doc["_id"]),
                    "content": chunk,
                }
            )
    else:
        _doc_chunks.append(
            {"id": str(_doc["_id"]), "mongo_id": str(_doc["_id"]), "content": _content}
        )
    store.upsert_documents(_doc_chunks)


if __name__ == "__main__":
    all_docs = list(
        db.mackinac_research_docs.find({"source": "Michigan Administrative Code"})
    )
    print(f"length of all docs: {len(all_docs)}")

    batch_start_time = time.time()
    for i, _doc in enumerate(all_docs):
        if i % 100 == 0 and i != 0:
            batch_end_time = time.time()
            print(
                f"Inserted 100 docs in {batch_end_time - batch_start_time:.2f} seconds"
            )
            print(f"Processing {i+1} of {len(all_docs)}")
            batch_start_time = time.time()
        elif i % 100 == 0:
            print(f"Processing {i+1} of {len(all_docs)}")
        _sync_mac_doc_to_pinecone(_doc)
