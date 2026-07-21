-- Module 12 — Migration 00022
-- Universal Search & Command Center (DL-026). Extends the existing
-- universal_search() RPC (Module 2, migration 00013) rather than
-- replacing it — activating infrastructure that's been dormant since
-- it was written. Adds real fts indexing to the three tables with
-- enough query volume to justify it; two new tables for saved
-- searches and search history.

-- ── fts columns for promises, action_items, coaching_summaries ─────
ALTER TABLE promises ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce(text, ''))) STORED;
CREATE INDEX idx_promises_fts ON promises USING gin(fts);

ALTER TABLE action_items ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')
  ) STORED;
CREATE INDEX idx_action_items_fts ON action_items USING gin(fts);

ALTER TABLE coaching_summaries ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(specific_coaching, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(best_moment, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(missed_opportunity, '')), 'B')
  ) STORED;
CREATE INDEX idx_coaching_summaries_fts ON coaching_summaries USING gin(fts);

-- ── Extend universal_search(): 3 existing branches kept verbatim, ──
-- 5 new branches added. CREATE OR REPLACE, not a new function —
-- callers (none yet — this is the RPC's first real activation) always
-- get the full, current set of searchable types under one name.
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

    UNION ALL

    SELECT
      'promise'::text,
      p.id,
      coalesce(comp.name, 'Unknown') || ' — ' || p.direction || ' promise',
      p.status || coalesce(', due ' || to_char(p.due_date, 'Mon DD, YYYY'), ''),
      p.text,
      ts_rank(p.fts, websearch_to_tsquery('english', search_query))::float
    FROM promises p
    LEFT JOIN companies comp ON p.company_id = comp.id
    WHERE p.user_id = search_user_id
      AND p.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'follow_up'::text,
      a.id,
      a.title,
      coalesce(comp.name, 'Unknown') || coalesce(', due ' || to_char(a.due_date, 'Mon DD, YYYY'), ''),
      coalesce(a.description, ''),
      ts_rank(a.fts, websearch_to_tsquery('english', search_query))::float
    FROM action_items a
    LEFT JOIN companies comp ON a.company_id = comp.id
    WHERE a.user_id = search_user_id
      AND a.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'coaching'::text,
      cs.interaction_id,
      coalesce(comp.name, 'Unknown') || ' — coaching (' || cs.overall_score::text || '/10)',
      to_char(cs.created_at, 'Mon DD, YYYY'),
      coalesce(cs.specific_coaching, ''),
      ts_rank(cs.fts, websearch_to_tsquery('english', search_query))::float
    FROM coaching_summaries cs
    LEFT JOIN interactions i ON i.id = cs.interaction_id
    LEFT JOIN companies comp ON comp.id = i.company_id
    WHERE cs.user_id = search_user_id
      AND cs.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'email'::text,
      e.id,
      coalesce(e.subject, '(no subject)'),
      coalesce(comp.name, '') || ' · ' || e.status,
      coalesce(e.subject, ''),
      CASE WHEN e.subject ILIKE '%' || search_query || '%' THEN 0.5 ELSE 0.1 END::float
    FROM emails e
    LEFT JOIN companies comp ON e.company_id = comp.id
    WHERE e.user_id = search_user_id
      AND e.subject ILIKE '%' || search_query || '%'

    UNION ALL

    SELECT
      'fact_change'::text,
      f.id,
      coalesce(comp.name, ct.first_name, 'Unknown') || ' — ' || f.field_name || ' changed',
      to_char(f.changed_at, 'Mon DD, YYYY'),
      coalesce(f.old_value, '(none)') || ' → ' || coalesce(f.new_value, '(none)'),
      CASE WHEN f.field_name ILIKE '%' || search_query || '%'
        OR f.old_value ILIKE '%' || search_query || '%'
        OR f.new_value ILIKE '%' || search_query || '%'
        THEN 0.5 ELSE 0.1 END::float
    FROM fact_change_log f
    LEFT JOIN companies comp ON f.company_id = comp.id
    LEFT JOIN contacts ct ON f.contact_id = ct.id
    WHERE f.user_id = search_user_id
      AND (f.field_name ILIKE '%' || search_query || '%'
        OR f.old_value ILIKE '%' || search_query || '%'
        OR f.new_value ILIKE '%' || search_query || '%')
  )
  SELECT * FROM results
  WHERE relevance > 0
  ORDER BY relevance DESC
  LIMIT result_limit;
$$;

-- ── saved_searches ───────────────────────────────────────────────
CREATE TABLE saved_searches (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  name            text NOT NULL,
  query_text      text NULL,
  filters         jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_pinned       boolean NOT NULL DEFAULT false,

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_saved_searches_user ON saved_searches(user_id);

CREATE TRIGGER trg_saved_searches_updated_at
  BEFORE UPDATE ON saved_searches
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE saved_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_searches FORCE ROW LEVEL SECURITY;
CREATE POLICY "Users see own saved_searches" ON saved_searches
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ── search_history ────────────────────────────────────────────────
-- Recent query log, not a full audit trail — capped by application
-- logic (keep the most recent N per user), not by a DB constraint.
CREATE TABLE search_history (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  query_text      text NOT NULL,
  result_count    integer NOT NULL DEFAULT 0,
  executed_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_search_history_user ON search_history(user_id, executed_at DESC);

ALTER TABLE search_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_history FORCE ROW LEVEL SECURITY;
CREATE POLICY "Users see own search_history" ON search_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
