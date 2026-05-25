import os
import json
from dotenv import load_dotenv
from vector_store import VectorStore
from pinecone import Pinecone

# Load environment variables
load_dotenv()

# Initialize Pinecone client
pinecone_client = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))

# 1. Instantiate
store = VectorStore(
    index_name=os.getenv("PINECONE_INDEX"),
    pinecone_client=pinecone_client
)

# read the file from the mcl_data/mcl_sections_20250707_181442.json
with open("raw_data/mcl/mcl_sections_enhanced_20250709_212829.json", "r") as f:
    docs = json.load(f)
    print(f"total docs: {len(docs)}")

# 2. Upsert documents
store.upsert_documents(docs)

# 3. Query
# print("Querying...")
# matches = store.query(
#     query_text="total water area of Michiga",
#     top_k=1,
#     # filter={"history_year": {"$gte": 1990}}  # metadata filtering example
# )

# for m in matches:
#     print(m["id"], m["score"], m.get("metadata"))
