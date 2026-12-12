-- Record format 13 -> 14 (decision 0038): names in the person's own script.
-- Run only through src/db.js upgradeDatabase (node src/db.js upgrade), which checks every statement
-- and compares the result with db/schema.sql. The column starts empty for every subject, so no
-- snapshot changes: the view gives shape 2 only to a subject with a native name.

ALTER TABLE subjects ADD COLUMN name_native TEXT CHECK (name_native IS NULL
                          OR (name_native GLOB ('*[' || char(880, 45, 4446, 4449, 45, 5759, 5761, 45, 6157, 6159, 45, 6831, 6912, 45, 7423, 11264, 45, 11359, 11392, 45, 11492, 11499, 45, 11743, 12353, 45, 12438, 12445, 45, 12643, 12645, 45, 12686, 12704, 45, 12735, 12784, 45, 12799, 13312, 45, 19903, 19968, 45, 40959, 40960, 45, 42124, 42192, 45, 42751, 43008, 45, 43823, 43888, 45, 55295, 63744, 45, 64255, 131072, 45, 262143) || ']*')
                              AND NOT name_native GLOB ('*[' || char(1564, 8206, 45, 8207, 8234, 45, 8238, 8294, 45, 8297) || ']*')
                              AND instr(CAST(name_native AS BLOB), x'00') = 0));

DROP VIEW publishable;

CREATE VIEW publishable AS
SELECT
  c.id AS claim_id,
  json_object(
    'format', CASE WHEN sub.name_native IS NULL THEN 1 ELSE 2 END,
    'claim', json_object(
      'id', c.id, 'type', c.type, 'domain', c.domain,
      'speaker_role_fr', c.speaker_role_fr, 'speaker_role_en', c.speaker_role_en,
      'quote_original', c.quote_original, 'lang', c.lang,
      'quote_fr', c.quote_fr, 'quote_en', c.quote_en,
      'said_on', c.said_on, 'source_locator', c.source_locator,
      'verifiability', c.verifiability,
      'deadline', c.deadline, 'deadline_basis', c.deadline_basis,
      'criteria_fr', c.criteria_fr, 'criteria_en', c.criteria_en),
    'subject', json_patch(json_object(
      'id', sub.id, 'wikidata_id', sub.wikidata_id,
      'name', sub.name, 'kind', sub.kind, 'country', sub.country),
      json_object('name_native', sub.name_native)),
    'origin', json_object(
      'id', o.id, 'kind', o.kind, 'url', o.url, 'title', o.title, 'publisher', o.publisher,
      'published_on', o.published_on, 'retrieved_on', o.retrieved_on,
      'sha256', o.sha256, 'media_type', o.media_type, 'lang', o.lang),
    'verdict', json_object(
      'verdict', v.verdict, 'summary_fr', v.summary_fr, 'summary_en', v.summary_en,
      'open_question_fr', v.open_question_fr, 'open_question_en', v.open_question_en,
      'decided_by', v.decided_by, 'based_on_round', v.based_on_round,
      'rules_version', v.rules_version, 'rules_applied', json(v.rules_applied)),
    'evidence', json((
      SELECT json_group_array(json_object(
               'source_id', e.source_id,
               'excerpt', e.excerpt, 'excerpt_fr', e.excerpt_fr, 'excerpt_en', e.excerpt_en,
               'locator', e.locator,
               'kind', s.kind, 'url', s.url, 'title', s.title, 'publisher', s.publisher,
               'published_on', s.published_on, 'retrieved_on', s.retrieved_on,
               'sha256', s.sha256, 'media_type', s.media_type, 'lang', s.lang) ORDER BY e.id)
      FROM verdict_evidence e
      JOIN sources s ON s.id = e.source_id
      WHERE e.verdict_id = v.id)),
    -- Every recorded vote, of every round; verdict.based_on_round says which round counts.
    'jury', json((
      SELECT json_group_array(json_object(
               'round', j.round, 'provider', j.provider, 'model', j.model,
               'prompt_version', j.prompt_version, 'verdict', j.verdict) ORDER BY j.id)
      FROM jury_votes j
      WHERE j.claim_id = c.id))
  ) AS snapshot
FROM claims c
JOIN subjects sub ON sub.id = c.subject_id
JOIN sources o ON o.id = c.source_id
JOIN verdicts v ON v.claim_id = c.id
JOIN publication_checks k ON k.claim_id = c.id
WHERE k.has_subject AND k.origin_is_own_words AND k.has_verdict
  AND k.verdict_fits_verifiability AND k.summary_stated AND k.outcome_has_evidence AND k.evidence_is_primary
  AND k.rules_recorded AND k.bilingual;
