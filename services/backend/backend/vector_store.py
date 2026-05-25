import os
from typing import List, Dict, Any, Optional

import dspy
from pinecone import Pinecone

class VectorStore:
    def __init__(
        self,
        index_name: str,
        pinecone_client: Pinecone,
        embed_model: str = "openai/text-embedding-3-large",
        batch_size: int = 100
    ):
        # Initialize DSPy Embedder for hosted models
        self.embedder = dspy.Embedder(embed_model, batch_size=batch_size, dimensions=3072)

        # Use provided Pinecone client
        self.pc = pinecone_client

        # Assume index exists and connect to it
        self.index_name = index_name
        self.index = self.pc.Index(index_name)

    def upsert_documents(self, docs: List[Dict[str, Any]]) -> None:
        """
        Upsert a list of documents into Pinecone.
        Each doc must have: 'id': str, 'content': str, optional 'metadata': dict.
        """
        # Prepare texts for embedding (Enhance with structural info for Issue 9)
        
        contents = [doc["content"] for doc in docs]
        # Extract texts and compute embeddings in batch
        embeddings = self.embedder(contents)

        # Prepare upsert payload
        vectors = []
        total_docs = len(docs)
        for i, (doc, emb) in enumerate(zip(docs, embeddings)):
            # print("Doc: ", doc)
            vectors.append({
                "id": doc["id"],
                "values": emb.tolist(),
                "metadata": doc
            })
            
            # Print progress every 100 docs
            if (i + 1) % 100 == 0:
                progress = ((i + 1) / total_docs) * 100
                print(f"Processed {i + 1}/{total_docs} documents ({progress:.1f}%)")
        
        # Upsert into Pinecone
        self.index.upsert(vectors=vectors)

    def query(
        self,
        query_text: str,
        top_k: int = 3,
        include_metadata: bool = True,
        include_values: bool = False,
        filter: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        """
        Query the index with a text prompt and return top_k matches.
        """
        # Compute query embedding
        q_emb = self.embedder([query_text])[0].tolist()

        # Perform similarity search
        response = self.index.query(
            vector=q_emb,
            top_k=top_k,
            include_values=include_values,
            include_metadata=include_metadata,
            filter=filter
        )
        # Extract matches
        results = []
        for match in response.matches:
            result = {
                "id": match.id,
                "score": match.score
            }
            if include_metadata:
                result["metadata"] = match.metadata
            if include_values:
                result["values"] = match.values
            results.append(result)
        return results
