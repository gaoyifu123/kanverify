// A person's name in their own script (decision 0038): how it is shown, and the one way to set it.
//
//   node src/subjects.js native <subject id> <name in own script> --source <url> [--db <database>] [--log <actions.jsonl>]
//   node src/subjects.js native <subject id> --clear --source <url> [...]      (empties it, logged the same way)
//
// The form needs a source like everything else (principle 2): Wikidata's "name in native language" (P1559)
// or the person's own official page. The command refuses without one and logs it to the desk's action log.
// How it is shown is in src/names.js.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { openDatabase } from './db.js';
import { DEFAULT_LOG_PATH, appendAction } from './desk.js';

export { nameHtml, nativeLang } from './names.js';

// The schema's rule (db/schema.sql, subjects.name_native) plus what is easier to say here: a real letter of any
// script but Latin (the same rule for every script, principle 3), no control or format character anywhere (bidi
// controls, zero-width characters, soft hyphens, tags), and none of the Hangul fillers, letters that show nothing.
const NON_LATIN_LETTER = /(?=\p{L})(?![\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}])./u;
const NEVER = /[\p{Cc}\p{Cf}\u115F\u1160\u3164\uFFA0]/u;

/** The form as it is stored (NFC), or an error saying why it is not a native name. */
function checkedForm(nameNative) {
  const form = typeof nameNative === 'string' ? nameNative.normalize('NFC') : '';
  const why = !form ? 'it is empty'
    : NEVER.test(form) ? 'it holds a control, format or filler character'
      : !NON_LATIN_LETTER.test(form) ? 'it holds no letter of a non-Latin script'
        : null;
  if (why) throw new Error(`${JSON.stringify(nameNative)} is not a native name: ${why}`);
  return form;
}

/**
 * Sets a subject's native name (null empties it) and logs the source, in one step: if the log cannot be written, the
 * change is undone.
 * @returns the log entry
 */
export function setNameNative(db, subjectId, nameNative, { source, logPath = DEFAULT_LOG_PATH, now = new Date() } = {}) {
  const url = typeof source === 'string' ? source.trim() : '';
  if (!url) throw new Error('a native name needs a source (--source <url>): Wikidata P1559 or the person\'s own official page');
  if (!/^https?:\/\/\S+$/i.test(url)) throw new Error(`the source must be an http(s) address, not ${JSON.stringify(source)}`);
  const form = nameNative === null ? null : checkedForm(nameNative);
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT name_native FROM subjects WHERE id = ?').get(subjectId);
    if (!row) throw new Error(`there is no subject ${subjectId}`);
    try {
      db.prepare('UPDATE subjects SET name_native = ? WHERE id = ?').run(form, subjectId);
    } catch (error) {
      if (/CHECK constraint failed: name_native/.test(error.message)) {
        throw new Error(`${JSON.stringify(nameNative)} is not a native name: refused by the CHECK on subjects.name_native`);
      }
      throw error;
    }
    const entry = appendAction(logPath, {
      queue: 'subject', item: `s${subjectId}`, action: 'set_name_native', subject_id: subjectId,
      name_native: form, was: row.name_native, source_url: url,
    }, now);
    db.exec('COMMIT');
    return entry;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const usage = 'Usage: node src/subjects.js native <subject id> (<name in own script> | --clear) --source <url> [--db <database>] [--log <actions.jsonl>]';
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: process.argv.slice(2), allowPositionals: true,
      options: { source: { type: 'string' }, clear: { type: 'boolean' }, db: { type: 'string' }, log: { type: 'string' } },
    }));
  } catch (error) {
    console.error(`${error.message}\n${usage}`);
    process.exit(2);
  }
  const [command, id, nameNative] = positionals;
  const clear = values.clear === true;
  if (command !== 'native' || !/^[1-9]\d*$/.test(id ?? '') || positionals.length !== (clear ? 2 : 3)) {
    console.error(usage);
    process.exit(2);
  }
  if (!values.source?.trim()) {
    console.error(`Refused: a native name needs a source (--source <url>), Wikidata P1559 or the person's own official page. Nothing was changed.\n${usage}`);
    process.exit(2);
  }
  const db = values.db ? openDatabase(resolve(values.db)) : openDatabase();
  try {
    const entry = setNameNative(db, Number(id), clear ? null : nameNative, { source: values.source, logPath: values.log ? resolve(values.log) : DEFAULT_LOG_PATH });
    console.log(`Subject ${id}: name_native = ${entry.name_native ?? 'empty'} (was ${entry.was ?? 'empty'}); source ${entry.source_url} logged as ${entry.id}.`);
    console.log('Its published items now show "changed, not confirmed" at the desk; the site shows the form after they are confirmed again.');
  } catch (error) {
    console.error(`Refused: ${error.message}. Nothing was changed.`);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}
