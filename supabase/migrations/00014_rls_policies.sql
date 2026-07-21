-- Module 2 — Migration 00014
-- Row Level Security (Master Spec Section 3.2 + Section 9.2).
-- Every table enforces auth.uid() = user_id. No table in this schema is
-- ever shipped without RLS enabled (Section 17.8).

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE coaching_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE coaching_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE embeddings.interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE embeddings.companies ENABLE ROW LEVEL SECURITY;

-- Also force RLS for the table owner so a future service-role misconfiguration
-- (e.g. an Edge Function accidentally running as the table owner instead of
-- through PostgREST's authenticated role) still can't bypass it silently.
ALTER TABLE companies FORCE ROW LEVEL SECURITY;
ALTER TABLE contacts FORCE ROW LEVEL SECURITY;
ALTER TABLE interactions FORCE ROW LEVEL SECURITY;
ALTER TABLE action_items FORCE ROW LEVEL SECURITY;
ALTER TABLE emails FORCE ROW LEVEL SECURITY;
ALTER TABLE coaching_scores FORCE ROW LEVEL SECURITY;
ALTER TABLE coaching_summaries FORCE ROW LEVEL SECURITY;
ALTER TABLE patterns FORCE ROW LEVEL SECURITY;
ALTER TABLE daily_briefs FORCE ROW LEVEL SECURITY;
ALTER TABLE lead_imports FORCE ROW LEVEL SECURITY;
ALTER TABLE contact_companies FORCE ROW LEVEL SECURITY;
ALTER TABLE embeddings.interactions FORCE ROW LEVEL SECURITY;
ALTER TABLE embeddings.companies FORCE ROW LEVEL SECURITY;

CREATE POLICY "Users see own companies"
  ON companies FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own contacts"
  ON contacts FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own interactions"
  ON interactions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own action_items"
  ON action_items FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own emails"
  ON emails FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own coaching_scores"
  ON coaching_scores FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own coaching_summaries"
  ON coaching_summaries FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own patterns"
  ON patterns FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own daily_briefs"
  ON daily_briefs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own lead_imports"
  ON lead_imports FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own contact_companies"
  ON contact_companies FOR ALL
  USING (contact_id IN (SELECT id FROM contacts WHERE user_id = auth.uid()))
  WITH CHECK (contact_id IN (SELECT id FROM contacts WHERE user_id = auth.uid()));
CREATE POLICY "Users see own interaction_embeddings"
  ON embeddings.interactions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users see own company_embeddings"
  ON embeddings.companies FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
