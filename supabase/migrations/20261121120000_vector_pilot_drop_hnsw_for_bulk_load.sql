-- Remove the vector_pilot search index before the Pinecone copy.
--
-- About 848,000 vectors are about to be copied from Pinecone into
-- vector_pilot (phase 1 of the Pinecone to pgvector move). With this index
-- in place, every inserted row also updates the index. That makes the copy
-- much slower and keeps the production database busy while people use the
-- app. The index would also add about 6.5 GB of disk during the copy.
--
-- Nothing reads vector_pilot yet: chat still searches Pinecone, and the RSS
-- job only writes here. So removing the index changes nothing for users.
--
-- No rows are changed. The primary key and the namespace index stay.
-- The search index is built again in phase 2, once the copy is done and
-- before chat starts reading pgvector.

drop index if exists public.vector_pilot_embedding_hnsw_idx;
