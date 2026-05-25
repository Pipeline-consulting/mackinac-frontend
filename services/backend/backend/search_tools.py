import os
from typing import List, Dict, Any, Optional
from backend.vector_store import VectorStore
from pymongo import MongoClient
from bson import ObjectId
from pinecone import Pinecone

from dotenv import load_dotenv

load_dotenv()

# print env
print(f"MONGO_CONN: {os.getenv('MONGO_CONN')}")
print(f"MONGO_DB_NAME: {os.getenv('MONGO_DB_NAME')}")

# init MongoClient
mongo_client = MongoClient(os.getenv("MONGO_CONN"))
db = mongo_client[os.getenv("MONGO_DB_NAME", "mackinac")]
mackinac_research_main_collection = db[
    os.getenv("MACKINAC_RESEARCH_MAIN_COLLECTION", "mackinac_research_docs")
]

# Initialize Pinecone client
pinecone_client = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))

# print list of all the sources
sources = list(db.sources.find({}))
print(f"sources: {sources}")
print(f"total sources: {len(sources)}")


def clean_text(text: str) -> str:
    """Remove tabs and extra spaces from text."""
    # Replace tabs with single space
    text = text.replace("\t", " ")

    # Replace multiple spaces with single space
    text = " ".join(text.split())

    # Remove leading/trailing whitespace
    text = text.strip()

    return text


def get_domain_priority(url: str) -> int:
    """
    Return a priority score for a URL based on its domain.
    Lower numbers = higher priority.
    .gov = 1 (highest), .edu = 2, .org = 3, .com = 4 (lowest)
    """
    if not url:
        return 5  # Unknown/no URL gets lowest priority

    url_lower = url.lower()
    if ".gov" in url_lower:
        return 1
    elif ".edu" in url_lower:
        return 2
    elif ".org" in url_lower:
        return 3
    elif ".com" in url_lower:
        return 4
    else:
        return 5  # Other domains


def sort_results_by_domain_priority(
    results: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Sort search results by domain priority.
    Results from .gov domains appear first, then .edu, .org, and .com.
    """

    def get_result_priority(result: Dict[str, Any]) -> int:
        # Try to extract URL from various possible locations in the result
        metadata = result.get("metadata", {})
        url = (
            metadata.get("url", "")
            or metadata.get("reference_url", "")
            or result.get("url", "")
        )
        return get_domain_priority(url)

    return sorted(results, key=get_result_priority)


def parse_date_string(date_str: str) -> Optional[str]:
    """
    Parse various date formats and return a normalized YYYY-MM-DD string for comparison.
    Returns None if parsing fails.
    """
    from datetime import datetime

    if not date_str:
        return None

    # Common date formats to try
    date_formats = [
        "%Y-%m-%d",
        "%m/%d/%Y",
        "%B %d, %Y",
        "%b %d, %Y",
        "%Y",
        "%d-%m-%Y",
    ]

    for fmt in date_formats:
        try:
            parsed = datetime.strptime(str(date_str).strip(), fmt)
            return parsed.strftime("%Y-%m-%d")
        except ValueError:
            continue

    # Fallback: Try to extract a 4-digit year (1900-2099)
    import re

    year_match = re.search(r"\b(20[0-2][0-9]|19[0-9]{2})\b", str(date_str))
    if year_match:
        return f"{year_match.group(1)}-01-01"

    return None


def deduplicate_by_latest_version(
    results: List[Dict[str, Any]], query: Optional[str] = None
) -> List[Dict[str, Any]]:
    """
    Remove duplicate documents and keep only the latest version based on date metadata.
    Groups results by title/section number and keeps the one with the most recent date.
    """
    from collections import defaultdict

    # Group results by a normalized key (title or section number)
    grouped = defaultdict(list)

    for result in results:
        metadata = result.get("metadata", {})
        title = (
            metadata.get("title", "")
            or metadata.get("section", "")
            or result.get("id", "")
        )
        content_text = str(metadata.get("content", "")).lower()
        title_lower = str(title).lower()

        # Determine the grouping key
        import re

        bill_pattern = r"\b(hb|sb|house bill|senate bill)\s*(\d+)\b"
        key = None

        # 1. Try query-aware grouping (prioritize bill the user asked about)
        if query:
            query_bills = re.findall(bill_pattern, str(query).lower())
            for prefix_raw, num in query_bills:
                if num in title_lower or num in content_text:
                    prefix_norm = (
                        "hb" if "hb" in prefix_raw or "house" in prefix_raw else "sb"
                    )
                    key = f"{prefix_norm}{num}"
                    break

        # 2. Fallback to general bill detection if no query match
        if not key:
            bill_match = re.search(bill_pattern, title_lower)
            if not bill_match:
                # Check first 500 chars for a bill number
                bill_match = re.search(bill_pattern, content_text[:500])

            if bill_match:
                prefix = (
                    "hb"
                    if "hb" in bill_match.group(1) or "house" in bill_match.group(1)
                    else "sb"
                )
                key = f"{prefix}{bill_match.group(2)}"

        # 3. Fallback to title/ID
        if not key:
            key = title_lower.strip()

        if key:
            # Store a reference to the key for debugging
            result["dedup_key"] = key
            grouped[key].append(result)

    deduplicated = []
    for key, group in grouped.items():
        if len(group) == 1:
            deduplicated.append(group[0])
        else:
            # Find the one with the latest date
            best_result = group[0]
            best_date = "0000-00-00"

            for result in group:
                metadata = result.get("metadata", {})
                # Try various date fields
                date_str = (
                    metadata.get("last_updated")
                    or metadata.get("date")
                    or metadata.get("effective_date")
                    or metadata.get("published_date")
                    or
                    # Fallback: check content for years if metadata is missing
                    (
                        str(metadata.get("content", ""))[:1000]
                        if not best_date or best_date == "0000-00-00"
                        else ""
                    )
                )
                parsed_date = parse_date_string(str(date_str))
                if parsed_date:
                    if parsed_date > best_date:
                        best_date = parsed_date
                        best_result = result

            deduplicated.append(best_result)

    return deduplicated


def format_context(all_ids: List[str]) -> str:
    """
    Format search results as context for the LLM.
    Fetches from the combined mcl_mac_data collection, which includes MCL, MAC, and Mackinac Website Publications/Articles.
    """
    try:
        if not all_ids:
            return "No relevant documents found."

        all_object_ids = [ObjectId(id) for id in all_ids if ObjectId.is_valid(id)]
        # fetch data from combined collection
        combined_data_cursor = mackinac_research_main_collection.find(
            {"_id": {"$in": all_object_ids}}
        )
        combined_data_dict = {str(doc["_id"]): doc for doc in combined_data_cursor}

        # Preserve original order from all_ids
        combined_data = []
        for doc_id in all_ids:
            if doc_id in combined_data_dict:
                combined_data.append(combined_data_dict[doc_id])
                # Remove to prevent duplicates in context if all_ids has them
                del combined_data_dict[doc_id]

        context_parts = []
        for result in combined_data:
            source = result.get("source", "")

            # MCL
            if source == "Michigan Compiled Laws":
                content = (
                    f"Reference URL: {os.getenv('FRONTEND_URL')}/regulation/{result['_id']}\n"
                    f"Title: {result.get('title', '')}\n"
                    f"Source: {source}\n"
                    f"Content: {result.get('content', '')}\n"
                    f"Act Info: {result.get('act_info', '')}"
                )
            # MAC
            elif source == "Michigan Administrative Code":
                html_content = result.get("html_content")
                # Support both string and dict type for html_content/text_content
                mac_text_content = ""
                if isinstance(html_content, dict):
                    mac_text_content = html_content.get("text_content", "")
                elif isinstance(html_content, str):
                    mac_text_content = html_content
                content = (
                    f"Reference URL: {os.getenv('FRONTEND_URL')}/regulation/{result['_id']}\n"
                    f"Title: {result.get('title', '')}\n"
                    f"Department: {result.get('department', '')}\n"
                    f"Bureau: {result.get('bureau', '')}\n"
                    f"Content: {mac_text_content}\n"
                    f"Start: {result.get('start', '')}\n"
                    f"End: {result.get('end', '')}\n"
                    f"Last Updated: {result.get('last_updated', '')}"
                )
            # Mackinac Website Publications/Articles
            elif source == "Mackinac Website Publications/Articles":
                pub_date = result.get(
                    "PostDate", result.get("publish_date", result.get("date", ""))
                )
                content = (
                    f"Reference URL: {os.getenv('FRONTEND_URL')}/regulation/{result['_id']}\n"
                    f"Source Type: Mackinac Center Publication/Article\n"
                    f"Title: {result.get('title', result.get('Title', ''))}\n"
                    f"Published: {pub_date if pub_date else 'Date unknown'}\n"
                    f"Content: {result.get('content', '')}\n"
                    f"By: {result.get('AuthorList', '') if result.get('AuthorList') else 'N/A'}"
                )

                # print the title and the author list
                print(f"Title: {result.get('title', result.get('Title', ''))}")
                print(
                    f"Author List: {result.get('AuthorList', '') if result.get('AuthorList') else 'N/A'}"
                )
            else:
                # fallback if unknown source type, just print title/contents
                content = (
                    f"Reference URL: {os.getenv('FRONTEND_URL')}/regulation/{result['_id']}\n"
                    f"Title: {result.get('title', result.get('Title', ''))}\n"
                    f"Source: {source}\n"
                    f"Content: {result.get('content', '')}"
                )

            # minimizing content length (Issue 10: Increased limit for long articles)
            if len(content) > 30000:
                content = content[:30000]

            context_parts.append(content)

        return "\n--\n".join(context_parts)

    except Exception as e:
        print(f"Error in format_context at line {e.__traceback__.tb_lineno}: {str(e)}")
        return ""


class SearchTools:
    def __init__(self, vector_store=None):
        if vector_store is None:
            # Fallback to default vector store if none provided
            print(
                f"Using default vector store with index name: {os.getenv('PINECONE_INDEX')}"
            )
            self.rag = VectorStore(
                index_name=os.getenv("PINECONE_INDEX"),
                pinecone_client=self.pinecone_client,
            )
        else:
            print(
                f"Using provided vector store with index name: {vector_store.index_name}"
            )
            self.rag = vector_store
        # Store search results for source tracking
        self.last_search_results = []

        # Context retention metadata (Issue 6)
        self.active_context_metadata = []
        # IDs already shown in the conversation, used to prevent repeats on "show me more"
        self.excluded_ids = []

        # Initialize MongoDB connection
        self.mongo_client = MongoClient(os.getenv("MONGO_CONN"))
        self.db = self.mongo_client[os.getenv("MONGO_DB_NAME", "mackinac")]

    def set_excluded_ids(self, ids: List[str]):
        """Set IDs to exclude from Pinecone metadata.id in subsequent searches."""
        normalized_ids = []
        seen = set()
        for raw_id in ids or []:
            if raw_id is None:
                continue
            candidate = str(raw_id).strip()
            if not candidate:
                continue
            if "_chunk_" in candidate:
                candidate = candidate.split("_chunk_")[0]
            if candidate not in seen:
                seen.add(candidate)
                normalized_ids.append(candidate)

        self.excluded_ids = normalized_ids
        if self.excluded_ids:
            print(f"DEBUG: Excluding {len(self.excluded_ids)} previously fetched IDs")

    def set_context_metadata(self, metadata_list: List[Dict[str, Any]]):
        """Set the active context metadata from previous conversation turns."""
        self.active_context_metadata = metadata_list
        if metadata_list:
            print(f"DEBUG: Context metadata set: {len(metadata_list)} sources")

    def search_similar_tool(
        self, query: str, limit: int = 10, similarity_threshold: float = 0.5
    ) -> str:
        """
        DSPy Tool: Search Michigan policy documents using hybrid search (vector + MongoDB search index).

        Args:
            query: The text query to search for.
            limit: Maximum number of results to return.
            similarity_threshold: Minimum similarity score threshold.

        Returns:
            A formatted string containing relevant document excerpts.
        """
        print("search_similar_tool called")
        print("query raw: ", query)
        try:
            # adding a log to check if this is getting called
            print("search_similar_tool called")

            all_results = []

            # remove the file context from the query
            query = query.split("----")[0]
            self.last_query = query
            print("User Query from Search Tool:", query)

            # --- Issue 6: Dynamic Query Expansion ---
            search_query = query
            if self.active_context_metadata:
                anchor_blobs = []
                for ctx in self.active_context_metadata:
                    blob = (
                        str(ctx.get("title", "")) + " " + str(ctx.get("content", ""))
                    ).lower()
                    anchor_blobs.append(blob)
                combined_anchor = " ".join(anchor_blobs)

                # Topic keywords to append if detected in previous turn (Specific terms ONLY)
                topic_nudge_map = {
                    "education": "school student pupil teacher k-12 scholarship",
                    "health": "medicaid hospital doctor nursing medical hmo",
                    "corrections": "prison jail inmate parole warden mdoc",
                    "business": "liquor lottery commerce business",
                }

                nudge_terms = []
                for topic, terms in topic_nudge_map.items():
                    # Check if the previous turn was firmly in this topic's domain
                    if any(kw in combined_anchor for kw in terms.split()):
                        nudge_terms.append(terms)

                if nudge_terms:
                    # Clearer nudge: Append the topic keyword as a required MUST-LIKE term
                    search_query = (
                        f"{query} {' '.join(set(' '.join(nudge_terms).split()))}"
                    )
                    print(f"⚓️ Topic Nudge Applied: '{search_query}'")

            # Get results from Pinecone RAG - Use a wider window to ensure topic docs are found
            # Increased top_k to 100 to catch documents that need boosting but have low vector score (Issue 10)
            print(f"Querying Pinecone with index name: {self.rag.index_name}")
            print(f"Search Query: {search_query}")
            print(f"Query {query}")
            pinecone_filter = None
            if self.excluded_ids:
                # Filter on metadata.id. This assumes vectors are upserted with metadata field "id".
                pinecone_filter = {"id": {"$nin": self.excluded_ids}}

            try:
                pinecone_results = self.rag.query(
                    query_text=search_query,
                    top_k=limit,
                    include_metadata=True,
                    filter=pinecone_filter,
                )
            except Exception as query_error:
                # Safe fallback: if filter syntax/index metadata config fails, run without exclusion.
                print(
                    f"Warning: Pinecone query with exclusion filter failed: {query_error}. "
                    "Retrying without exclusion filter."
                )
                pinecone_results = self.rag.query(
                    query_text=search_query, top_k=limit, include_metadata=True
                )

            if pinecone_results:
                print(f"found {len(pinecone_results)} pinecone results")

                # print the pinecone results, title and the score
                print("--------------------------------")
                print("Pinecone Results:")
                for i, result in enumerate[Dict[str, Any]](pinecone_results, 1):
                    print(f"[{i}] score={result.get('score')} id={result.get('id')}")
                    print(
                        f"    title: {(result.get('metadata') or {}).get('title', '')[:70]}"
                    )
                    print(
                        f"    content: {((result.get('metadata') or {}).get('content') or '')[:150]}..."
                    )
                    print()
                print("--------------------------------")

                all_results.extend(pinecone_results)
                self.last_search_results.extend(pinecone_results)
                # print("Pinecone Sample!", all_results[-1])

            # Get MongoDB search results using the current Pinecone index name
            mongo_results = self._search_mongodb_index(query, 2)
            # print(f"mongo results: {mongo_results}")
            if mongo_results:
                print(f"found {len(mongo_results)} mongo results")
                all_results.extend(mongo_results)
                self.last_search_results.extend(mongo_results)
                # print("Mongo Sample!", all_results[-1])

            # --- Issue 9: Structural Precision Injection ---
            # If the query contains "Article X" or "Chapter Y", find those docs exactly in Mongo
            import re

            art_match = re.search(r"article\s+(\d+)", query.lower())
            chap_match = re.search(r"chapter\s+(\d+)", query.lower())

            if art_match or chap_match:
                filter_query = {}
                if art_match:
                    filter_query["article_number"] = art_match.group(1)
                if chap_match:
                    filter_query["chapter"] = chap_match.group(1)

                print(f"📌 Structural lookup in Mongo: {filter_query}")
                # Search in mcl_sections
                structural_docs = list(
                    self.db.mcl_sections.find(
                        filter_query,
                        {"content": 1, "title": 1, "article_number": 1, "chapter": 1},
                    ).limit(5)
                )
                if structural_docs:
                    print(
                        f"✅ Found {len(structural_docs)} structural matches in Mongo"
                    )
                    for doc in structural_docs:
                        res = {
                            "id": str(doc["_id"]),
                            "score": 0.99,  # High score to ensure it's considered
                            "metadata": {
                                "id": str(doc["_id"]),
                                "content": doc.get("content", ""),
                                "title": doc.get("title", ""),
                                "article_number": doc.get("article_number", ""),
                                "chapter": doc.get("chapter", ""),
                                "source": "Michigan Compiled Laws",
                            },
                        }
                        all_results.append(res)
                        self.last_search_results.append(res)

            # --- Issue enrichment: Fetch all ids and enrich all_results with metadata from Mongo BEFORE ranking ---
            metadata_map = {}

            all_ids = []
            for _result in all_results:
                _id = (
                    _result["id"].split("_")[0]
                    if "_chunk_" in _result["id"]
                    else _result["id"]
                )
                all_ids.append(_id)

            # Fetch from collections to enrich metadata
            obj_ids = [ObjectId(_id) for _id in all_ids if ObjectId.is_valid(_id)]
            for coll_name in ["mcl_mac_data", "mcpp-pubs", "mackinac_research_docs"]:
                cursor = self.db[coll_name].find({"_id": {"$in": obj_ids}})
                for doc in cursor:
                    doc_id = str(doc["_id"])
                    if doc_id not in metadata_map:
                        # Clean doc for metadata
                        doc.pop("content", None)
                        doc.pop("html_content", None)
                        metadata_map[doc_id] = doc

            # Update results with enriched metadata
            for res in all_results:
                _id = res["id"].split("_")[0] if "_chunk_" in res["id"] else res["id"]
                if _id in metadata_map:
                    # Merge - keep existing (like specific score) but add missing metadata
                    res["metadata"].update(metadata_map[_id])

            # Re-rank results for context retention and domain priority
            all_results = self._rank_results(all_results)
            self.last_search_results = all_results
            print(f"Results enriched and ranked - {len(all_results)} results")

            # Remove publications hard-excluded by recency (>15 years old)
            excluded = [r for r in all_results if r.get("_exclude_old")]
            if excluded:
                print(
                    f"🗑️ Excluding {len(excluded)} old publications (>15 years): {[r.get('metadata', {}).get('title', r['id'])[:60] for r in excluded]}"
                )
            all_results = [r for r in all_results if not r.get("_exclude_old")]

            # Rebuild all_ids from ranked results (respecting rank order) and cap to limit
            all_ids = []
            seen_ids = set()
            for r in all_results:
                _id = r["id"].split("_")[0] if "_chunk_" in r["id"] else r["id"]
                if _id not in seen_ids:
                    seen_ids.add(_id)
                    all_ids.append(_id)
            all_ids = all_ids[:limit]
            print(f"all ids (ranked, top {limit}): {len(all_ids)} {all_ids}")

            if len(all_ids) > 0:
                context = format_context(all_ids)
                # NOTE: Only save context if env is not production
                if os.getenv("ENV", "development") != "production":
                    with open("context.txt", "w") as f:
                        f.write(context)
                    print("Context saved to context.txt")
                return context
            else:
                return ""
        except Exception as e:
            print(
                f"Error in search_similar_tool at line {e.__traceback__.tb_lineno}: {str(e)}"
            )
            return ""

    def _search_mongodb_index(self, query: str, limit: int) -> List[Dict[str, Any]]:
        """
        Search MongoDB search index using the current Pinecone index name to find the corresponding source.

        Args:
            query: The search query
            limit: Maximum number of results to return

        Returns:
            List of search results formatted similar to Pinecone results
        """
        try:
            # Get the current Pinecone index name from vector store
            pinecone_index_name = self.rag.index_name
            if not pinecone_index_name:
                print("No Pinecone index name available")
                return []

            # Find source by pinecone_index field
            source = self.db.sources.find_one({"pinecone_index": pinecone_index_name})

            if not source:
                print(f"Source not found for Pinecone index: {pinecone_index_name}")
                return []

            search_index = source.get("search_index")
            if not search_index:
                print(
                    f"No search index configured for Pinecone index: {pinecone_index_name}"
                )
                return []

            # Get collection for this source
            source_id = str(source["_id"])
            collection, collection_name = self._get_collection_for_source(source_id)
            if collection is None:
                print(f"Collection not found for source: {source_id}")
                return []

            # Build MongoDB Atlas Search pipeline
            pipeline = [
                {
                    "$search": {
                        "index": search_index,
                        "text": {
                            "query": query,
                            "path": [
                                "content",
                                "html_content.text_content",
                                "title",
                                "section_number",
                                "chapter",
                                "classification",
                                "act_info",
                            ],
                        },
                    }
                },
                {"$addFields": {"search_score": {"$meta": "searchScore"}}},
                {
                    "$project": {
                        "title": 1,
                        "content": 1,
                        "html_content.text_content": 1,
                        "search_score": 1,
                        "_id": 1,
                        "article_number": 1,
                        "chapter": 1,
                        "section_number": 1,
                        "url": 1,
                        "source": 1,
                        "source_url": 1,
                    }
                },
                {"$limit": limit},
            ]

            # Execute search
            search_results = list(collection.aggregate(pipeline))

            # Convert MongoDB results to format similar to Pinecone results
            formatted_results = []
            for doc in search_results:
                # Extract content and html_content.text_content
                title = doc.get("title", "")
                content = title + ", " + doc.get("content", "")
                html_text_content = doc.get("html_content", {}).get("text_content", "")

                # Combine content sources
                combined_content = content
                if html_text_content and html_text_content != content:
                    combined_content += f"\n\nHTML Content: {html_text_content}"

                # Format as dict similar to Pinecone results
                result = {
                    "id": str(doc["_id"]),
                    "score": doc.get("search_score", 0.0),
                    "metadata": {
                        "content": combined_content,
                        "title": doc.get("title", ""),
                        "article_number": doc.get("article_number", ""),
                        "chapter": doc.get("chapter", ""),
                        "section_number": doc.get("section_number", ""),
                        "url": doc.get("url", doc.get("source_url", "")),
                        "source": doc.get("source", "mongodb_search"),
                        "source_id": source_id,
                        "pinecone_index": pinecone_index_name,
                    },
                }
                formatted_results.append(result)

            return formatted_results

        except Exception as e:
            import sys

            print(
                f"Error in MongoDB search on line {sys.exc_info()[2].tb_lineno}: {str(e)}"
            )
            return []

    def _get_collection_for_source(self, source_id: str):
        """Get collection and collection name based on source_id from sources collection."""
        try:
            obj_id = ObjectId(source_id)

            # Query the sources collection to get the collection_name
            source = self.db.sources.find_one({"_id": obj_id})
            if not source:
                return None, None

            collection_name = source.get("collection_name")
            if not collection_name:
                return None, None

            # Get the actual collection using the collection_name
            collection = self.db[collection_name]

            return collection, collection_name

        except Exception:
            return None, None

    def get_sources_for_storage(self):
        """Get formatted sources from the last search results."""
        sources = []
        for result in self.last_search_results:
            metadata = result.get("metadata", {})

            # Extract title from various possible fields
            title = (
                metadata.get("title")
                or metadata.get("section")
                or metadata.get("chapter")
                or metadata.get("name")
                or f"Document {result.get('id', 'Unknown')}"
            )

            source = {
                "id": result["id"],
                "title": title,
                "score": result["score"],
                "content": (
                    metadata.get("content", "")[:200] + "..."
                    if metadata.get("content")
                    else ""
                ),
                "metadata": metadata,
            }
            sources.append(source)

        return sources

    def clear_search_results(self):
        """Clear stored search results for next request."""
        self.last_search_results = []

    def _rank_results(self, results: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Comprehensive result ranking (Issues 1, 5, 6, 7).
        1. Deduplicates by latest version.
        2. Applies soft boost for context retention based on department/chapter.
        3. Applies statutory priority (MCL/MAC > Publications).
        4. Sorts by boosted score and domain priority.
        """
        if not results:
            return []

        # 1. Deduplicate first so we don't boost old versions
        results = deduplicate_by_latest_version(
            results, getattr(self, "last_query", None)
        )

        # 2. Calculate final scores for each result
        for result in results:
            raw_score = result.get("score", 0.0)

            # --- Normalize Score Scale (Mongo vs Pinecone) ---
            # Mongo scores can be 10+, Pinecone are 0-1.
            # Scale everything to the Pinecone-like 0-1 range for fair boosting.
            if raw_score > 1.1:
                # Scale typical Mongo scores (approx 10-20) down to 0.8-0.95
                score = 0.80 + min(0.15, (raw_score / 100))
            else:
                score = raw_score

            # Sync back to result dict for transparency
            result["score"] = score

            metadata = result.get("metadata", {})

            # --- Issue 6: Context Retention Boost (STRENGTHENED - Full Text Anchoring) ---
            context_boost = 0.0
            if self.active_context_metadata:
                # 1. Extract anchor keywords from ALL previous context (content + title)
                anchor_blobs = []
                for ctx in self.active_context_metadata:
                    blob = (
                        str(ctx.get("title", ""))
                        + " "
                        + str(ctx.get("content", ""))
                        + " "
                        + str(ctx.get("department", ""))
                        + " "
                        + str(ctx.get("agency", ""))
                    ).lower()
                    anchor_blobs.append(blob)

                combined_anchor_text = " ".join(anchor_blobs)

                # Define distinct topic clusters (removed generic terms like 'funding'/'rates')
                topic_map = {
                    "education": [
                        "school",
                        "teacher",
                        "pupil",
                        "student",
                        "education",
                        "k-12",
                        "aid act",
                        "classroom",
                    ],
                    "health": [
                        "medicaid",
                        "michild",
                        "health",
                        "hospital",
                        "doctor",
                        "medical",
                        "hmo",
                        "nursing",
                        "clinic",
                    ],
                    "corrections": [
                        "prison",
                        "jail",
                        "correction",
                        "inmate",
                        "prisoner",
                        "parole",
                        "warden",
                        "mdoc",
                    ],
                    "legal": [
                        "statute",
                        "mcl",
                        "legal",
                        "court",
                        "attorney",
                        "prosecutor",
                        "judge",
                    ],
                    "tax_finance": [
                        "treasury",
                        "revenue",
                        "budget",
                        "taxation",
                        "income tax",
                        "liquor",
                    ],
                }

                # Identify which cluster the PREVIOUS context belongs to (Prioritize Education/Health/Corrections)
                active_clusters = []
                for cluster, keywords in topic_map.items():
                    # Count matches to find the STRONGEST cluster
                    matches = sum(1 for kw in keywords if kw in combined_anchor_text)
                    if matches >= 1:
                        active_clusters.append((cluster, matches))

                # Sort clusters by match density (strongest topic first)
                active_clusters.sort(key=lambda x: x[1], reverse=True)
                primary_cluster = active_clusters[0][0] if active_clusters else None

                # Now, check if the NEW result matches the PRIMARY cluster
                result_blob = (
                    str(metadata.get("title", ""))
                    + " "
                    + str(metadata.get("content", ""))
                    + " "
                    + str(metadata.get("department", ""))
                ).lower()

                if primary_cluster:
                    # Massively boost if it matches the primary topic
                    if any(kw in result_blob for kw in topic_map[primary_cluster]):
                        context_boost += 0.85
                    else:
                        # Penalty for crossing major topics if a primary cluster is active
                        if primary_cluster == "education" and any(
                            h_kw in result_blob for h_kw in topic_map["health"]
                        ):
                            context_boost -= (
                                0.20  # Actively demote Health when talking Education
                            )
                        elif primary_cluster == "health" and any(
                            e_kw in result_blob for e_kw in topic_map["education"]
                        ):
                            context_boost -= 0.20

                # 2. Hard Metadata Matches (secondary boost)
                for ctx in self.active_context_metadata:
                    if metadata.get("department") and metadata.get(
                        "department"
                    ) == ctx.get("department"):
                        context_boost += 0.10

            # --- Issue 6: Context Retention Boost ... (existing logic) ---
            # ... (lines 549-601) ...

            # --- Issue 10: Bill Number Boost ---
            bill_boost = 0.0
            import re

            bill_pattern = r"\b(hb|sb|house bill|senate bill)\s*(\d+)\b"
            query_bills = re.findall(bill_pattern, str(self.last_query).lower())

            if query_bills:
                content_text = str(metadata.get("content", "")).lower()
                title_text = str(metadata.get("title", "")).lower()

                for prefix_raw, num in query_bills:
                    # Look for "hb 5310" or "house bill 5310"
                    if num in title_text or num in content_text:
                        # Give a strong boost if the bill number matches
                        bill_boost += 0.45  # Increased boost to dominate

            # --- Issue 9: Structural Priority (Article/Chapter Match) ---
            structural_boost = 0.0
            import re

            # Extract numbers from query for structural lookup (e.g., "Article 24", "Chapter 339")
            # We look at the original query stored in self or passed in
            query_lower = str(getattr(self, "last_query", "")).lower()

            # Match "article \d+" or "chapter \d+" or "section \d+"
            art_match = re.search(r"article\s+(\d+)", query_lower)
            chap_match = re.search(r"chapter\s+(\d+)", query_lower)
            sec_match = re.search(r"section\s+([\d\.]+)", query_lower)

            if art_match:
                target_art = art_match.group(1)
                # Check metadata keys first
                meta_art = str(
                    metadata.get("article", metadata.get("article_number", ""))
                )
                content_text = str(metadata.get("content", "")).lower()

                if meta_art == target_art or f"article: {target_art}" in content_text:
                    structural_boost += 0.35  # Increased boost

            if chap_match:
                target_chap = chap_match.group(1)
                meta_chap = str(
                    metadata.get("chapter", metadata.get("chapter_number", ""))
                )
                content_text = str(metadata.get("content", "")).lower()

                if (
                    meta_chap == target_chap
                    or f"chapter: {target_chap}" in content_text
                ):
                    structural_boost += 0.25  # Increased boost

            if sec_match:
                target_sec = sec_match.group(1)
                meta_sec = str(
                    metadata.get("section", metadata.get("section_number", ""))
                )
                content_text = str(metadata.get("content", "")).lower()

                if (
                    target_sec in meta_sec
                    or f"title: 339.{target_sec}" in content_text
                    or f"sec. {target_sec}" in content_text
                ):
                    structural_boost += 0.20

            # --- Issue 7: Statutory Priority ---
            statutory_boost = 0.0
            source = metadata.get("source", "")
            if source in [
                "Michigan Compiled Laws",
                "Michigan Administrative Code",
                "MCL",
                "MAC",
            ]:
                statutory_boost = 0.15

            # --- Recency penalty for old publications ---
            recency_penalty = 0.0
            if source == "Mackinac Website Publications/Articles":
                from datetime import datetime
                import re as _re

                current_year = datetime.now().year

                date_str = str(
                    metadata.get("PostDate", "")
                    or metadata.get("publish_date", "")
                    or metadata.get("date", "")
                    or metadata.get("last_updated", "")
                )
                parsed = parse_date_string(date_str)
                doc_year = None
                if parsed:
                    try:
                        doc_year = int(parsed[:4])
                    except (ValueError, IndexError):
                        pass

                # Fallback: scan content for the most recent 4-digit year (1980-2029)
                if doc_year is None:
                    content_text = str(metadata.get("content", ""))[:3000]
                    years_in_content = [
                        int(y)
                        for y in _re.findall(
                            r"\b((?:19[89]\d|20[0-2]\d))\b", content_text
                        )
                    ]
                    if years_in_content:
                        doc_year = max(years_in_content)

                if doc_year is not None:
                    age = current_year - doc_year
                    if age > 15:
                        result["_exclude_old"] = True
                    elif age > 10:
                        recency_penalty = -0.40
                    elif age > 5:
                        recency_penalty = -0.15
                else:
                    recency_penalty = -0.25

            # Apply boosts (max boost capped to 0.85 to allow bill/structural/context to dominate)
            total_boost = max(
                -0.45,
                min(
                    context_boost
                    + bill_boost
                    + structural_boost
                    + statutory_boost
                    + recency_penalty,
                    0.85,
                ),
            )
            result["final_score"] = score + total_boost

            # Also factor in domain priority (Issue 1 & 7: Authenticity)
            url = (
                metadata.get("url", "")
                or metadata.get("reference_url", "")
                or result.get("url", "")
            )
            domain_priority = get_domain_priority(url)
            result["domain_priority"] = domain_priority

            # Convert domain priority (1-4) into a score boost
            # Priority 1 (.gov) -> +0.15
            # Priority 2 (.edu) -> +0.05
            # Priority 3 (.org) -> +0.02
            # Priority 4 (.com) -> +0.00
            domain_boost = 0.0
            if domain_priority == 1:
                domain_boost = 0.15
            elif domain_priority == 2:
                domain_boost = 0.05
            elif domain_priority == 3:
                domain_boost = 0.02

            # Final Score Calculation
            result["final_score"] = score + total_boost + domain_boost

        # 3. Sort by final score (desc)
        results.sort(key=lambda x: x.get("final_score", 0), reverse=True)

        return results
