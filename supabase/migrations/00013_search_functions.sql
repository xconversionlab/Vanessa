-- Module 2 — Migration 00013
-- Semantic + full-text search functions (Master Spec Section 3.2).

CREATE OR REPLACE FUNCTION search_interactions(
  query_embedding vector(1536),
  match_user_id uuid,
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  interaction_id uuid,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    ei.interaction_id,
    1 - (ei.embedding <=> query_embedding) as similarity
  FROM embeddings.interactions ei
  WHERE ei.user_id = match_user_id
    AND 1 - (ei.embedding <=> query_embedding) > match_threshold
  ORDER BY ei.embedding <=> query_embedding
  LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION universal_search(
  search_query text,
  search_user_id uuid,
  result_limit int DEFAULT 20
)
RETURNS TABLE (
  result_type text,
  result_id uuid,
  result_title text,
  result_subtitle text,
  result_snippet text,
  relevance float
)
LANGUAGE sql STABLE
AS $$
  WITH results AS (
    SELECT
      'company'::text AS result_type,
      c.id AS result_id,
      c.name AS result_title,
      c.company_type::text || ' · ' || coalesce(c.city, '') || ', ' || coalesce(c.state, '') AS result_subtitle,
      coalesce(c.ai_summary, c.notes, '') AS result_snippet,
      ts_rank(c.fts, websearch_to_tsquery('english', search_query))::float AS relevance
    FROM companies c
    WHERE c.user_id = search_user_id
      AND c.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'contact'::text,
      ct.id,
      ct.first_name || ' ' || coalesce(ct.last_name, ''),
      coalesce(ct.title, '') || coalesce(' at ' || comp.name, ''),
      coalesce(ct.ai_summary, ct.notes, ''),
      ts_rank(ct.fts, websearch_to_tsquery('english', search_query))::float
    FROM contacts ct
    LEFT JOIN companies comp ON ct.primary_company_id = comp.id
    WHERE ct.user_id = search_user_id
      AND ct.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'interaction'::text,
      i.id,
      coalesce(comp.name, 'Unknown') || ' — ' || i.channel::text,
      to_char(i.occurred_at, 'Mon DD, YYYY'),
      coalesce(i.ai_summary, i.ai_crm_notes, left(i.quo_summary, 200)),
      ts_rank(i.fts, websearch_to_tsquery('english', search_query))::float
    FROM interactions i
    LEFT JOIN companies comp ON i.company_id = comp.id
    WHERE i.user_id = search_user_id
      AND i.fts @@ websearch_to_tsquery('english', search_query)
  )
  SELECT * FROM results
  ORDER BY relevance DESC
  LIMIT result_limit;
$$;
