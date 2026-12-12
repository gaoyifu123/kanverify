-- Record format 14 -> 15 (Codex review of PR 1).
-- Run only through src/db.js upgradeDatabase (node src/db.js upgrade), which checks every statement
-- and compares the result with db/schema.sql.
--   Principle 1: an "unverifiable" verdict says why it cannot be checked, in its open question. The
--   verdicts table cannot be rebuilt, so the rule is two row guards plus the publication check
--   question_stated. The assertion below stops the upgrade if any verdict already breaks it.
--   Decision 0035: claims.second_source_id keeps the second media report of a quote. It starts empty,
--   so no snapshot changes (shape 3 only for a claim that has one).

ALTER TABLE claims ADD COLUMN second_source_id INTEGER REFERENCES sources(id) CHECK (second_source_id IS NULL OR second_source_id IS NOT source_id);

-- companion assertion: no "unverifiable" verdict is without its open question
SELECT id FROM verdicts
WHERE verdict = 'unverifiable'
  AND length(trim(coalesce(open_question_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) = 0
  AND length(trim(coalesce(open_question_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) = 0;

CREATE TRIGGER verdicts_unverifiable_says_why_insert BEFORE INSERT ON verdicts
WHEN NEW.verdict = 'unverifiable'
     AND length(trim(coalesce(NEW.open_question_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) = 0
     AND length(trim(coalesce(NEW.open_question_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) = 0
BEGIN
  SELECT RAISE(ABORT, 'an "unverifiable" verdict says why it cannot be checked, or which condition did not arise, in its open question (principle 1)');
END;

CREATE TRIGGER verdicts_unverifiable_says_why_update BEFORE UPDATE ON verdicts
WHEN NEW.verdict = 'unverifiable'
     AND length(trim(coalesce(NEW.open_question_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) = 0
     AND length(trim(coalesce(NEW.open_question_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) = 0
BEGIN
  SELECT RAISE(ABORT, 'an "unverifiable" verdict says why it cannot be checked, or which condition did not arise, in its open question (principle 1)');
END;

DROP VIEW publishable;

DROP VIEW publication_checks;

CREATE VIEW publication_checks AS
SELECT
  c.id AS claim_id,
  (sub.id IS NOT NULL) AS has_subject,
  -- The origin exists and is the speaker's own published words.
  (coalesce(o.kind, '') IN ('platform', 'statement')) AS origin_is_own_words,
  (v.id IS NOT NULL) AS has_verdict,
  -- A claim that is vague or hedged cannot be checked, so its only verdict is
  -- "unverifiable" (verdict-standard.md section 2). A measurable claim may take any
  -- verdict, "unverifiable" included (its condition never arose).
  (v.id IS NOT NULL
   AND (c.verifiability = 'measurable' OR v.verdict = 'unverifiable')) AS verdict_fits_verifiability,
  -- Principle 1: "to_evaluate" says what is missing, and "unverifiable" why it cannot be checked
  -- or which condition did not arise, in the open question (format 15). The row check and the row
  -- guards require it in one language when it is written; this holds it at publication too, and
  -- "bilingual" below requires both.
  (v.id IS NOT NULL
   AND (v.verdict NOT IN ('to_evaluate', 'unverifiable')
        OR length(trim(coalesce(v.open_question_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) > 0
        OR length(trim(coalesce(v.open_question_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279, 8206, 8207, 12644, 4447, 4448, 65440, 10240, 6158, 65039))) > 0)) AS question_stated,
  -- Decision 0035 (format 15): the second report of a quote, when there is one, is a 'statement'
  -- that exists, from another publisher (kv_publisher_key) than the origin, with another archived
  -- file. Like the origin it is never evidence.
  (c.second_source_id IS NULL
   OR EXISTS (SELECT 1 FROM sources s2
              WHERE s2.id = c.second_source_id AND s2.kind = 'statement'
                AND o.id IS NOT NULL
                AND kv_publisher_key(s2.publisher) IS NOT kv_publisher_key(o.publisher)
                AND s2.sha256 <> o.sha256)) AS second_origin_fits,
  -- Every verdict except "pending" explains itself in a summary (decision 0008). Here in
  -- at least one language; the summary pair in "bilingual" then requires both.
  (v.id IS NOT NULL
   AND (v.verdict = 'pending'
        OR length(trim(coalesce(v.summary_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0
        OR length(trim(coalesce(v.summary_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0)) AS summary_stated,
  -- EV-1: a verdict that asserts something about the world rests on evidence: one existing
  -- official document, or two independent sources from different publishers. That is
  -- "came_true", "partly_came_true", "not_came_true", and "unverifiable" on a measurable
  -- claim (VG-2: the evidence shows its condition never arose; principle 2). "unverifiable"
  -- on a vague or hedged claim (VG-1) follows from the wording alone and needs none.
  -- RN-1 row 5: for "not_came_true" on a measurable claim, one public reversal by the
  -- speaker is also enough, if it was published on or after the day the claim was made and on
  -- or before its deadline (one after the deadline changes nothing, row 7). The type list is
  -- RN-1's switch, the same as REVERSAL_TYPES in src/rules.js (and in evidence_is_primary
  -- below); a test checks they agree. Two independent
  -- sources means two documents with different publishers (kv_publisher_key) and different
  -- archived files (sha256).
  (v.id IS NOT NULL
   AND (v.verdict IN ('pending', 'to_evaluate')
        OR (v.verdict = 'unverifiable' AND c.verifiability IS NOT 'measurable')
        OR (v.verdict = 'not_came_true' AND c.type IN ('promise') AND c.verifiability = 'measurable'
            AND EXISTS (SELECT 1 FROM verdict_evidence e JOIN sources s ON s.id = e.source_id
                        WHERE e.verdict_id = v.id AND s.kind = 'renunciation'
                          AND s.published_on >= c.said_on AND s.published_on <= c.deadline))
        OR EXISTS (SELECT 1 FROM verdict_evidence e JOIN sources s ON s.id = e.source_id
                   WHERE e.verdict_id = v.id
                     AND s.kind IN ('law', 'gazette', 'statistic', 'budget', 'parliament',
                                    'court', 'audit', 'official'))
        OR EXISTS (SELECT 1
                   FROM verdict_evidence e1 JOIN sources s1 ON s1.id = e1.source_id,
                        verdict_evidence e2 JOIN sources s2 ON s2.id = e2.source_id
                   WHERE e1.verdict_id = v.id AND e2.verdict_id = v.id
                     AND s1.kind IN ('media', 'dataset_study') AND s2.kind IN ('media', 'dataset_study')
                     AND kv_publisher_key(s1.publisher) IS NOT kv_publisher_key(s2.publisher)
                     AND s1.sha256 <> s2.sha256))) AS outcome_has_evidence,
  -- EV-2: a statement is a lead, never evidence — whoever made it. RN-1: a 'renunciation' (a
  -- public reversal by the speaker) may stand among the evidence only in row 5 — under
  -- "not_came_true", on a measurable claim of a type on RN-1's list, published on or after the
  -- day the claim was made and on or before its deadline (the same
  -- condition as outcome_has_evidence above, and src/rules.js renunciationAdmitted). Under
  -- every other verdict, on a type not on the list, on a vague or hedged claim, undated, or dated
  -- outside that window it is refused (rows 1-4, 7). That it is not dated after the day of
  -- confirmation is checked in confirm() (futureEvidence), as for every source.
  -- Evidence whose source is missing does not count.
  (NOT EXISTS (SELECT 1 FROM verdict_evidence e LEFT JOIN sources s ON s.id = e.source_id
               WHERE e.verdict_id = v.id
                 AND (s.id IS NULL
                      OR s.kind IN ('platform', 'statement')
                      OR (s.kind = 'renunciation'
                          AND NOT (c.type IN ('promise') AND c.verifiability = 'measurable'
                                   AND v.verdict = 'not_came_true'
                                   AND s.published_on IS NOT NULL AND c.deadline IS NOT NULL
                                   AND s.published_on >= c.said_on AND s.published_on <= c.deadline))))) AS evidence_is_primary,
  -- Decision 0014: the rules a verdict was judged by are recorded. The row checks require a
  -- version and a non-empty JSON list; here every item must be a distinct rule id of the form
  -- used in verdict-standard.md ('DL-2': two capital letters, a hyphen, a number without a
  -- leading zero, nothing hidden after a NUL). Whether the ids exist in that version is for
  -- the desk and the vote checks (src/standard.js).
  (v.id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM json_each(v.rules_applied) r
                   WHERE r.type IS NOT 'text'
                      OR r.value NOT GLOB '[A-Z][A-Z]-[1-9]*'
                      OR substr(r.value, 4) GLOB '*[^0-9]*'
                      OR length(CAST(r.value AS BLOB)) <> length(r.value))
   AND (SELECT count(DISTINCT r.value) FROM json_each(v.rules_applied) r) = json_array_length(v.rules_applied)) AS rules_recorded,
  -- Both sites show the same record (decision 0007). Blank counts as missing.
  --   Quoted text: the claim's quote, and every evidence excerpt, has a translation into
  --     French unless its own language is French, and into English unless it is English.
  --     An excerpt has no translation into its source's own language.
  --   Our own text: every FR/EN pair (speaker role, criteria, summary, open question) is
  --     in both languages or in neither. Where the text is required, that means in both:
  --     the criteria of a measurable claim (required by the claims row check), the open
  --     question of "to_evaluate" (the verdicts row check) and the summary (summary_stated).
  ((c.lang = 'fr' OR length(trim(coalesce(c.quote_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0)
   AND (c.lang = 'en' OR length(trim(coalesce(c.quote_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0)
   AND ((length(trim(coalesce(c.speaker_role_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0)
        = (length(trim(coalesce(c.speaker_role_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0))
   AND ((length(trim(coalesce(c.criteria_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0)
        = (length(trim(coalesce(c.criteria_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0))
   AND ((length(trim(coalesce(v.summary_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0)
        = (length(trim(coalesce(v.summary_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0))
   AND ((length(trim(coalesce(v.open_question_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0)
        = (length(trim(coalesce(v.open_question_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) > 0))
   AND NOT EXISTS (
     SELECT 1 FROM verdict_evidence e JOIN sources s ON s.id = e.source_id
     WHERE e.verdict_id = v.id
       AND (CASE WHEN s.lang = 'fr' THEN e.excerpt_fr IS NOT NULL
                 ELSE length(trim(coalesce(e.excerpt_fr, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) = 0 END
            OR CASE WHEN s.lang = 'en' THEN e.excerpt_en IS NOT NULL
                    ELSE length(trim(coalesce(e.excerpt_en, ''), char(32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279))) = 0 END))) AS bilingual
FROM claims c
LEFT JOIN subjects sub ON sub.id = c.subject_id
LEFT JOIN sources o ON o.id = c.source_id
LEFT JOIN verdicts v ON v.claim_id = c.id;

CREATE VIEW publishable AS
SELECT
  c.id AS claim_id,
  json_patch(json_object(
    'format', CASE WHEN c.second_source_id IS NOT NULL THEN 3 WHEN sub.name_native IS NULL THEN 1 ELSE 2 END,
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
  ),
  -- Shape 3 (format 15, decision 0035): the second report of the quote, last. A claim without one
  -- gets no key at all (json_patch with a null value adds none), so its snapshot keeps shape 1 or 2
  -- byte for byte.
  json_object('second_origin', json((SELECT json_object(
      'id', o2.id, 'kind', o2.kind, 'url', o2.url, 'title', o2.title, 'publisher', o2.publisher,
      'published_on', o2.published_on, 'retrieved_on', o2.retrieved_on,
      'sha256', o2.sha256, 'media_type', o2.media_type, 'lang', o2.lang)
    FROM sources o2 WHERE o2.id = c.second_source_id)))) AS snapshot
FROM claims c
JOIN subjects sub ON sub.id = c.subject_id
JOIN sources o ON o.id = c.source_id
JOIN verdicts v ON v.claim_id = c.id
JOIN publication_checks k ON k.claim_id = c.id
WHERE k.has_subject AND k.origin_is_own_words AND k.second_origin_fits AND k.has_verdict
  AND k.verdict_fits_verifiability AND k.question_stated AND k.summary_stated AND k.outcome_has_evidence AND k.evidence_is_primary
  AND k.rules_recorded AND k.bilingual;
