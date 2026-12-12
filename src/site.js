// Static site generator: writes the French and English sites from the ledger.
//
// Input is the ledger alone (decision 0005): every page is built from `publications`,
// read through `current_publications` for what is current. The workspace tables are never
// read. Output follows design/ia.md section 2 exactly.
//
// What must never be published is removed in the one query that reads the ledger
// (readLedger), before any page is built:
//   - a withdrawal's snapshot (it repeats the withdrawn content);
//   - the snapshot of the entry a withdrawal took down (it is the same content);
//   - every snapshot of a claim whose current entry is a withdrawal (its page shows only
//     the notice; ia.md: "Nothing from any snapshot");
//   - confirmed_by and review_seconds (internal).
// Pages only ever see what that query returns.
//
// Usage: npm run site            builds into dist/ from data/kanverify.db
//        node src/site.js <dir>  builds into <dir>

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db.js';
import { loadStandard } from './standard.js';
import { jurorLabel, loadMakers, makerMark } from './site-makers.js';
import { nameHtml } from './names.js';

const here = dirname(fileURLToPath(import.meta.url));
const MOCKUPS = resolve(here, '../design/mockups');
const ASSETS = resolve(here, 'site-assets');
const MAKERS = join(ASSETS, 'makers'); // the jurors' maker marks and their source notes (decision 0031)
const MARKER = '.kanverify-site';

// Founder, 2026-11-22: the corrections address for now.
export const CORRECTIONS_EMAIL = 'kanverify@gmail.com';

const LANGS = ['fr', 'en'];
const VERDICTS = ['unverifiable', 'pending', 'to_evaluate', 'came_true', 'partly_came_true', 'not_came_true'];
// The rows of claim_domains, in order (db/schema.sql; a test keeps them equal). The "Topics"
// link opens the first one.
export const DOMAINS = ['economy', 'tax', 'employment', 'health', 'education', 'environment', 'energy', 'security',
  'defence', 'justice', 'immigration', 'foreign_affairs', 'institutions', 'social', 'housing', 'transport',
  'agriculture', 'digital', 'culture', 'other'];
const NB = String.fromCharCode(160); // no-break space
const NNB = String.fromCharCode(0x202f); // narrow no-break space (components.md "Jury line": before each French colon)
// French elision: de → d’, que → qu’ before a vowel or h ("Promesse d’Emmanuel Macron"). An aspirated h is not detected.
const elide = (word, next) => `${/^[aeiouyhàâäéèêëîïôöûüœæ]/iu.test(next) ? `${word.slice(0, -1)}’` : `${word} `}${next}`;

// The snapshot shapes this code can show (the snapshot's "format", db/schema.sql publishable).
// A shape not listed here stops the build rather than being shown wrongly.
const SNAPSHOT_FORMATS = new Set([1, 2, 3]); // 2: subject.name_native (decision 0038); 3: second_origin (decision 0035)

const T = {
  en: {
    v: { unverifiable: 'Unverifiable', pending: 'Pending', to_evaluate: 'To be assessed', came_true: 'Came true', partly_came_true: 'Partly came true', not_came_true: 'Did not come true' },
    ty: { promise: 'Promise', prediction: 'Prediction' },
    d: { economy: 'Economy', tax: 'Tax', employment: 'Employment and work', health: 'Health', education: 'Education and research', environment: 'Environment', energy: 'Energy', defence: 'Defence', security: 'Internal security', justice: 'Justice', immigration: 'Immigration and asylum', foreign_affairs: 'Foreign and European affairs', institutions: 'Institutions and public life', social: 'Social protection', housing: 'Housing', transport: 'Transport', agriculture: 'Agriculture and fisheries', digital: 'Digital', culture: 'Culture, media and sport', other: 'Other topics' },
    kind: { platform: 'Platform', statement: 'Statement', renunciation: 'Public reversal by the speaker', law: 'Law', gazette: 'Official gazette', statistic: 'Official statistics', budget: 'Budget document', parliament: 'Parliamentary record', court: 'Court decision', audit: 'Public audit report', official: 'Official document', media: 'News report', dataset_study: 'Study with published data' },
    sk: { person: 'Person', party: 'Party', government: 'Government', institution: 'Institution' },
    verif: { measurable: 'Measurable', vague: 'Vague', hedged: 'Hedged' },
    m: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    items: (n) => (n === 1 ? '1 item' : `${n} items`),
    deadline: 'Deadline', inferred: 'inferred: end of term', stated: 'stated', as: 'as', transl: 'Translation',
    none: 'No items.', nothing: 'Nothing has been published yet.',
    main: 'Main', topics: 'Topics', method: 'Method', corrections: 'Corrections',
    requestCorrection: 'Request a correction', darkTheme: 'Dark theme',
    footerLine: 'Every verdict rests on original documents and is confirmed by a person before publication.', how: 'How',
    homeTitle: 'KANVERIFY — a chronicle of public promises',
    homeH1: 'A chronicle of public promises and predictions',
    tagline: 'A chronicle of what was promised or predicted in public, and what became of it.',
    people: 'People and parties',
    verdictsMean: 'What the verdicts mean',
    topic: 'Topic', country: 'Country', allCountries: 'All', order: 'Order', byName: 'By name', byItems: 'By number of items',
    noneTopic: 'No items on this topic: ',
    itemNo: (id) => `Item ${id}`, by: (type, name, date) => `${type} by ${name}, ${date}`,
    translFrom: (name) => `Translation from ${name}`,
    original: (name) => `Original (${name})`,
    missing: 'What is missing', openQuestion: 'Open question',
    basedOn: 'Based on', and: 'and', wording: 'the wording itself', noDeadline: 'No deadline',
    confirmedOn: (d) => `Confirmed by a person on ${d}`,
    fullRecord: 'Full record', evidence: (n) => `Evidence ${n}`,
    // Decision 0014: the rules a verdict was judged by, under it (one muted line; for the designer to refine).
    // Decision 0014; design/components.md "Rules applied and the rules page".
    rulesApplied: (v) => `Rules applied, version ${v}`, rulesTitle: (v) => `Verdict rules, version ${v}`,
    rulesIntro: (v) => `Each verdict on this site names the rules it was judged by. These are the rules of version ${v}, in plain words. A rule is never changed in place: a changed rule gets a new id, in a new version.`,
    rulesNewer: (link) => `A newer version exists: ${link}. Each verdict keeps the version it was judged under.`,
    rulesVersion: (v) => `version ${v}`, rulesStandards: 'Standards', rulesRules: 'Rules',
    document: 'Document', location: 'Location', address: 'Original address', retrieved: 'Retrieved on', fingerprint: 'Fingerprint (SHA-256)',
    whereSaid: 'Where it was said', who: 'Who', publishedBy: 'Published by', alsoReported: 'Also reported by',
    copies: 'We keep a copy of each file; copies are not published. The fingerprint lets anyone check that a copy they hold is the same file.',
    criteria: 'Criteria',
    basisStated: (type) => `The deadline is stated in the ${type === 'prediction' ? 'prediction' : 'promise'}.`,
    basisInferred: (d) => `The promise gives no date. The deadline is the end of the term sought, ${d}.`, // promises only (VG-3)
    howDecided: 'How this was decided', confirmedShort: 'Confirmed by a person',
    jurySummary: (n, unanimous) => `AI jury: ${n === 1 ? '1 vote' : `${n} votes`}${unanimous ? '' : ', not unanimous'}`,
    decidedHuman: 'Verdict written by a person.', decidedJury: 'Verdict proposed by the AI jury.',
    juryListed: 'The AI jury’s first assessments are listed as recorded.', howJury: 'How the jury works',
    // components.md "Jury line": the person first, then each member's vote.
    juryPerson: {
      confirmed: (d) => `Confirmed by a person on ${d}.`,
      divided: (d) => `Decided by a person on ${d}; the AI jury was divided.`,
      changed: (d) => `Changed by a person on ${d}; the AI jury voted otherwise.`,
      none: (d) => `Written by a person on ${d}, without an AI jury vote.`,
      majority: (d) => `Not yet reviewed by a person. Published on ${d} on the AI jury’s majority.`, // B2: only after B1
    },
    juryMember: (name, vote) => `${name}: ${vote}`, howDecidedLink: 'How it was decided',
    company: 'Company', model: 'Model', instructions: 'Instructions', vote: 'Vote',
    history: 'History', firstPublished: (d) => `First published ${d}`, updated: (n, d) => `Updated ${n === 1 ? 'once' : `${n} times`} since ${d}`,
    firstPub: 'first published', seeChange: 'see the change', withdrawnLabel: 'Withdrawn', publishedLabel: 'Published',
    mailSubject: (id) => `Item ${id}`,
    withdrawnH1: 'This item has been withdrawn from the archive.', withdrawnOn: (d) => `Withdrawn on ${d}`,
    histPublished: 'published', histWithdrawn: 'withdrawn', listedOn: 'listed on',
    correctionsIntro: 'Every change to a published item, newest first. The first publication of an item is not listed.',
    noCorrections: 'No corrections yet.', correctionsAsk: (a) => `To ask for a correction, write to ${a}. Please give the item number.`,
    subjectPage: 'Subject page', redirectNote: 'This page has moved:',
    chooseLang: 'Choose a language',
    rootLine: 'A chronicle of public promises and predictions',
    colon: ': ',
    // Round 4
    missingColon: 'What is missing:',
    noDate: 'No date', dateNotStated: 'Date not stated',
    fullRecordItem: (id) => `Full record, item ${id}`,
    asOf: (t) => `verdicts as of ${t}`,
    coverage: (n, m, name) =>
      `${n === 1 ? 'This item comes' : `These ${n} items come`} from ${m === 1 ? '1 document' : `${m} documents`}, listed below with the items taken from ${m === 1 ? 'it' : 'each'}. Anything ${name} said outside ${m === 1 ? 'this document' : 'these documents'} is not recorded here.`,
    notScore: 'These are counts, not a score.',
    itemsBySource: 'Items, by where they were said',
    legifrance: 'Légifrance (official database)',
    // Site v2 (design/site-v2.md §5). "updatedOn" is the spec's "updated": that key already names the History line.
    updatedOn: (d) => `Updated ${d}`, added: (n) => (n === 1 ? '1 new item' : `${n} new items`),
    correctionsArrow: 'Corrections →',
    quietNote: 'Vague statements are kept and will be counted in a later phase.',
    countsAria: 'Counts by verdict', balance: 'Status balance',
    balanceSub: 'Left of the line: Unverifiable, Pending, To be assessed. Right of the line: Came true, Partly came true, Did not come true.',
    groupBy: 'Group by', byTopic: 'People / Country → Theme', byCountry: 'Theme → Country',
    recent: 'Recent', recentSub: 'Recently published and verified items.',
    search: 'Search', searchHint: 'Person or topic...', kindLabel: 'Type', allKinds: 'All', allTopics: 'All topics',
    shownOf: (k, n) => `${k} of ${n} items`, clearFilters: 'Clear filters',
    saidOn: (d) => `Said ${d}`, publishedOn: (d) => `Published ${d}`,
    reviewed: 'Reviewed by a person', notReviewed: 'Not yet reviewed by a person',
    footerLineMajority: 'Every verdict rests on original documents. Items marked “Not yet reviewed by a person” were published on the AI jury’s majority; all others were confirmed by a person.',
    filterVerdict: 'Filter by verdict', filterTopic: 'Filter by topic', allN: (n) => `All ${n}`,
    barsHeading: 'Counts by person (shared scale)', countsOrder: (labels) => `Order of counts: ${labels.join(' · ')}.`,
    itemsOnTopic: 'Items on this topic', summaryH: 'Summary', deadlineOn: (d) => `Deadline ${d}`,
    juryTally: (k, n, verdict) => `AI jury: ${k} of ${n} say ${verdict}`, juryHeading: 'AI jury',
    chainSaid: 'Said', chainConfirmed: 'Confirmed', chainPublished: 'Published', chainByPerson: 'Person',
    chainMajority: 'AI jury majority', chainStated: 'Stated', chainInferred: 'Inferred: end of term',
    mShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    otherLangName: 'Français',
    // Site v3 (design/site-v3-stitch-fidelity.md): Stitch's words, our content.
    backHome: '← Home', changeLog: 'Change log →', themeDark: 'Dark', themeLight: 'Light',
    addedShort: (n) => `+${n} added`,
    cLogged: 'Logged', cVerified: 'Verified', cToVerify: 'To be verified', // founder 2026-12-08 (Q1)
    skShort: { person: 'Public figure', party: 'Party' }, skLong: { person: 'Public figure', party: 'Political party' },
    balanceSubTopic: 'Left: to be verified · Right: verified (by theme).',
    balanceSubCountry: 'Left: to be verified · Right: verified (by country).',
    balanceSubPerson: 'Left: to be verified · Right: verified.',
    coverageDocs: (n, m, titles, name) =>
      `${n === 1 ? 'This item comes' : `These ${n} items come`} from ${m === 1 ? '1 document' : `${m} documents`} (${titles}). Anything ${name} said outside ${m === 1 ? 'this document' : 'these documents'} is not recorded here.`,
    groupPublished: (d) => `Published ${d}`, groupBroadcast: (d) => `Broadcast ${d}`,
    basedOnColon: 'Based on: ', andLast: ', and ', deadlineColon: (d) => `Deadline: ${d}`,
    topicSub: (who, allPersons, n, countries) => [
      who ? (allPersons ? (who === 1 ? '1 public figure' : `${who} public figures`) : (who === 1 ? '1 person or party' : `${who} people and parties`)) : null,
      `${n === 1 ? '1 item' : `${n} items`} recorded${countries ? ` across ${countries}` : ''}`,
    ].filter(Boolean).join(' · '),
    itemsInTopic: (t) => `Recorded items in ${t}`, countsOrderShort: (labels) => `Order of counts: ${labels.join(' · ')}.`,
    asOfShort: (d) => `as of ${d}`, deadlineShort: (d) => `deadline ${d}`, dueShort: (d) => `due ${d}`,
    juryRatio: (k, n, v) => `${k} / ${n} ${v}`,
    chainHeading: 'Based on, in date order', chainEvidence: 'Evidence', chainPassed: 'Passed', chainAwaiting: 'Awaiting',
    chainStatedIn: (t) => `Stated in ${t}`,
    pendingMeaning: 'Not due yet, and no result to record yet.',
    evLine: (kind, publisher, title, date, locator) => `${kind}, ${publisher} — ${title} (${date ? `published ${date}, ` : ''}${locator}).`,
    whereDoc: (title, locator) => `Document: ${title}, ${locator}.`,
    whereMeta: (who, date, language) => `Speaker: ${who} · Date: ${date} · Original language: ${language}.`,
    reviewer: 'Reviewer', verdictCol: 'Verdict', humanEditor: 'Human editor', confirmedOnShort: (d) => `Confirmed on ${d}`,
    histFirst: (v) => `Verdict first published: ${v}`, histChanged: (a, b) => `Verdict changed by a person: ${a} → ${b}`,
    histSame: (v) => `Verdict confirmed again by a person: ${v}`, histMajority: (v) => `Verdict published on the AI jury’s majority: ${v}`,
    correctionsLead: (a) => `A plain dated record of changes and items withdrawn from the archive. To ask for a correction, write to ${a}. Please give the item number.`,
    changedFromTo: (a, b) => `Verdict changed from ${a} to ${b}.`, republished: (v) => `Published again; verdict unchanged: ${v}.`,
    republishedPlain: 'Published again.', itemWithdrawn: (id) => `Item ${id} (Withdrawn)`,
    contents: 'Contents',
  },
  fr: {
    v: { unverifiable: 'Invérifiable', pending: 'En attente', to_evaluate: 'À évaluer', came_true: 'Réalisée', partly_came_true: 'Partiellement réalisée', not_came_true: 'Non réalisée' },
    ty: { promise: 'Promesse', prediction: 'Prévision' },
    d: { economy: 'Économie', tax: 'Fiscalité', employment: 'Emploi et travail', health: 'Santé', education: 'Éducation et recherche', environment: 'Environnement', energy: 'Énergie', defence: 'Défense', security: 'Sécurité intérieure', justice: 'Justice', immigration: 'Immigration et asile', foreign_affairs: 'Affaires étrangères et européennes', institutions: 'Institutions et vie publique', social: 'Protection sociale', housing: 'Logement', transport: 'Transports', agriculture: 'Agriculture et pêche', digital: 'Numérique', culture: 'Culture, médias et sport', other: 'Autres sujets' },
    kind: { platform: 'Programme', statement: 'Déclaration', renunciation: 'Revirement public de l’auteur', law: 'Texte de loi', gazette: 'Journal officiel', statistic: 'Statistique officielle', budget: 'Document budgétaire', parliament: 'Document parlementaire', court: 'Décision de justice', audit: 'Rapport d’audit public', official: 'Document officiel', media: 'Article de presse', dataset_study: 'Étude avec données publiées' },
    sk: { person: 'Personne', party: 'Parti', government: 'Gouvernement', institution: 'Institution' },
    verif: { measurable: 'Mesurable', vague: 'Imprécise', hedged: 'Assortie de réserves' },
    m: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    items: (n) => (n === 1 ? '1 élément' : `${n} éléments`),
    deadline: 'Échéance', inferred: `déduite${NB}: fin du mandat`, stated: 'fixée dans la promesse', as: 'en tant que', transl: 'Traduction',
    none: 'Aucun élément.', nothing: 'Rien n’a encore été publié.',
    main: 'Menu principal', topics: 'Thèmes', method: 'Méthode', corrections: 'Corrections',
    requestCorrection: 'Demander une correction', darkTheme: 'Thème sombre',
    footerLine: 'Chaque verdict repose sur des documents d’origine et est confirmé par une personne avant publication.', how: 'Comment',
    homeTitle: 'KANVERIFY — chronique des promesses publiques',
    homeH1: 'Chronique des promesses et prévisions publiques',
    tagline: 'Chronique de ce qui a été promis ou prédit publiquement, et de ce qu’il en est advenu.',
    people: 'Personnes et partis',
    verdictsMean: 'Ce que signifient les verdicts',
    topic: 'Sujet', country: 'Pays', allCountries: 'Tous', order: 'Ordre', byName: 'Par nom', byItems: 'Par nombre d’éléments',
    noneTopic: `Aucune fiche sur ce thème${NB}: `,
    itemNo: (id) => `Élément ${id}`, by: (type, name, date) => `${type} ${elide('de', name)}, ${date}`,
    translFrom: (name) => `Traduction ${/^[aeiouéèêâîôûy]/i.test(name) ? 'de l’' : 'du '}${name}`,
    original: (name) => `Original (${name})`,
    missing: 'Ce qui manque', openQuestion: 'Question en suspens',
    basedOn: 'Fondé sur', and: 'et', wording: 'la formulation elle-même', noDeadline: 'Pas d’échéance',
    confirmedOn: (d) => `Confirmé par une personne le ${d}`,
    fullRecord: 'Dossier complet', evidence: (n) => `Preuve ${n}`,
    rulesApplied: (v) => `Règles appliquées, version ${v}`, rulesTitle: (v) => `Règles de verdict, version ${v}`,
    rulesIntro: (v) => `Chaque verdict de ce site indique les règles selon lesquelles il a été rendu. Voici les règles de la version ${v}, en mots simples. Une règle n’est jamais modifiée sur place${NB}: une règle changée reçoit un nouvel identifiant, dans une nouvelle version.`,
    rulesNewer: (link) => `Une version plus récente existe${NB}: ${link}. Chaque verdict garde la version selon laquelle il a été rendu.`,
    rulesVersion: (v) => `version ${v}`, rulesStandards: 'Principes de jugement', rulesRules: 'Règles',
    document: 'Document', location: 'Emplacement', address: 'Adresse d’origine', retrieved: 'Date de collecte', fingerprint: 'Empreinte (SHA-256)',
    whereSaid: 'Où cela a été dit', who: 'Qui', publishedBy: 'Publié par', alsoReported: 'Également rapporté par',
    copies: `Nous conservons une copie de chaque fichier${NB}; les copies ne sont pas publiées. L’empreinte permet à chacun de vérifier qu’une copie en sa possession est bien le même fichier.`,
    criteria: 'Critères',
    basisStated: (type) => `L’échéance est fixée dans la ${type === 'prediction' ? 'prévision' : 'promesse'}.`,
    basisInferred: (d) => `La promesse ne donne pas de date. L’échéance est la fin du mandat brigué, le ${d}.`,
    howDecided: 'Comment cela a été décidé', confirmedShort: 'Confirmé par une personne',
    jurySummary: (n, unanimous) => `jury d’IA${NB}: ${n === 1 ? '1 vote' : `${n} votes`}${unanimous ? '' : ', non unanimes'}`,
    decidedHuman: 'Verdict rédigé par une personne.', decidedJury: 'Verdict proposé par le jury d’IA.',
    juryListed: 'Les premières évaluations du jury d’IA sont indiquées telles qu’enregistrées.', howJury: 'Fonctionnement du jury',
    juryPerson: {
      confirmed: (d) => `Confirmé par une personne le ${d}.`,
      divided: (d) => `Tranché par une personne le ${d}${NNB}; le jury d’IA était partagé.`,
      changed: (d) => `Modifié par une personne le ${d}${NNB}; le jury d’IA avait voté autrement.`,
      none: (d) => `Rédigé par une personne le ${d}, sans vote du jury d’IA.`,
      majority: (d) => `Pas encore relue par une personne. Publiée le ${d} sur la majorité du jury d’IA.`,
    },
    juryMember: (name, vote) => `${name}${NNB}: ${vote}`, howDecidedLink: 'Comment ce verdict a été rendu',
    company: 'Société', model: 'Modèle', instructions: 'Instructions', vote: 'Vote',
    history: 'Historique', firstPublished: (d) => `Première publication le ${d}`, updated: (n, d) => `Mise à jour ${n === 1 ? 'une fois' : `${n} fois`} depuis le ${d}`,
    firstPub: 'première publication', seeChange: 'voir la modification', withdrawnLabel: 'Retiré', publishedLabel: 'Publié',
    mailSubject: (id) => `Fiche ${id}`,
    withdrawnH1: 'Cet élément a été retiré des archives.', withdrawnOn: (d) => `Retiré le ${d}`,
    histPublished: 'publiée le', histWithdrawn: 'retirée le', listedOn: 'répertoriée sur la page',
    correctionsIntro: 'Toutes les modifications des fiches publiées, de la plus récente à la plus ancienne. La première publication d’une fiche n’est pas listée.',
    noCorrections: 'Aucune correction pour l’instant.', correctionsAsk: (a) => `Pour demander une correction, écrivez à ${a}. Merci d’indiquer le numéro de la fiche.`,
    subjectPage: 'Page de la personne', redirectNote: 'Cette page a changé d’adresse :',
    chooseLang: 'Choisir une langue',
    rootLine: 'Une chronique des promesses et prévisions publiques',
    colon: `${NB}: `,
    // Round 4
    missingColon: `Ce qui manque${NB}:`,
    noDate: 'Sans date', dateNotStated: 'Date non indiquée',
    fullRecordItem: (id) => `Fiche complète, élément ${id}`,
    asOf: (t) => `verdicts au ${t}`,
    coverage: (n, m, name) =>
      `${n === 1 ? 'Cette fiche provient' : `Ces ${n}${NB}fiches proviennent`} ${m === 1 ? 'd’un document, présenté' : `de ${m}${NB}documents, présentés`} ci-dessous avec les fiches tirées de ${m === 1 ? 'celui-ci' : 'chacun'}. Les propos ${elide('de', name)} tenus hors de ${m === 1 ? 'ce document' : 'ces documents'} ne sont pas enregistrés ici.`,
    notScore: 'Ce sont des décomptes, pas un score.',
    itemsBySource: 'Fiches, selon l’endroit où elles ont été formulées',
    legifrance: 'Légifrance (base officielle)',
    updatedOn: (d) => `Mis à jour le ${d}`, added: (n) => (n === 1 ? '1 nouvelle fiche' : `${n} nouvelles fiches`),
    correctionsArrow: 'Corrections →',
    quietNote: 'Les déclarations trop vagues sont conservées et seront comptées dans une phase ultérieure.',
    countsAria: 'Décomptes par verdict', balance: 'Équilibre des statuts',
    balanceSub: `À gauche du trait${NB}: Invérifiable, En attente, À évaluer. À droite du trait${NB}: Réalisée, Partiellement réalisée, Non réalisée.`,
    groupBy: 'Regrouper par', byTopic: 'Personne / Pays → Thème', byCountry: 'Thème → Pays',
    recent: 'Récents', recentSub: 'Éléments récemment publiés et vérifiés.',
    search: 'Rechercher', searchHint: 'Personne ou sujet...', kindLabel: 'Type', allKinds: 'Tous', allTopics: 'Tous les sujets',
    shownOf: (k, n) => `${k} sur ${n} éléments`, clearFilters: 'Effacer les filtres',
    saidOn: (d) => `Formulée le ${d}`, publishedOn: (d) => `Date de publication${NB}: ${d}`,
    reviewed: 'Relue par une personne', notReviewed: 'Pas encore relue par une personne',
    footerLineMajority: `Chaque verdict repose sur des documents d’origine. Les fiches marquées «${NB}Pas encore relue par une personne${NB}» ont été publiées sur la majorité du jury d’IA${NB}; toutes les autres ont été confirmées par une personne.`,
    filterVerdict: 'Filtrer par verdict', filterTopic: 'Filtrer par thème', allN: (n) => `Tous ${n}`,
    barsHeading: 'Décomptes par personne (échelle commune)', countsOrder: (labels) => `Ordre des décomptes${NB}: ${labels.join(' · ')}.`,
    itemsOnTopic: 'Fiches sur ce thème', summaryH: 'Résumé', deadlineOn: (d) => `Échéance${NB}: ${d}`,
    juryTally: (k, n, verdict) => `Jury IA${NB}: ${k} sur ${n} disent ${verdict}`, juryHeading: 'Jury IA',
    chainSaid: 'Déclaré', chainConfirmed: 'Confirmé', chainPublished: 'Publié', chainByPerson: 'Personne',
    chainMajority: 'Majorité du jury d’IA', chainStated: 'Énoncée', chainInferred: `Déduite${NB}: fin du mandat`,
    mShort: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
    otherLangName: 'English',
    backHome: '← Accueil', changeLog: 'Journal →', themeDark: 'Sombre', themeLight: 'Clair',
    addedShort: (n) => `+${n} ajoutées`,
    cLogged: 'Enregistrées', cVerified: 'Vérifiées', cToVerify: 'À vérifier',
    skShort: { person: 'Personnalité', party: 'Parti' }, skLong: { person: 'Personnalité publique', party: 'Parti politique' },
    balanceSubTopic: `Gauche${NB}: à vérifier · Droite${NB}: vérifiées (par thème).`,
    balanceSubCountry: `Gauche${NB}: à vérifier · Droite${NB}: vérifiées (par pays).`,
    balanceSubPerson: `Gauche${NB}: à vérifier · Droite${NB}: vérifiées.`,
    coverageDocs: (n, m, titles, name) =>
      `${n === 1 ? 'Cet élément provient' : `Ces ${n}${NB}éléments proviennent`} ${m === 1 ? 'd’un document' : `de ${m}${NB}documents`} (${titles}). Tout ce ${elide('que', name)} a dit en dehors de ${m === 1 ? 'ce document' : 'ces documents'} n’est pas consigné ici.`,
    groupPublished: (d) => `Publié le ${d}`, groupBroadcast: (d) => `Diffusé le ${d}`,
    basedOnColon: `D’après${NB}: `, andLast: ', et ', deadlineColon: (d) => `Échéance${NB}: ${d}`,
    topicSub: (who, allPersons, n, countries) => [
      who ? (allPersons ? (who === 1 ? '1 personnalité' : `${who} personnalités`) : (who === 1 ? '1 personne ou parti' : `${who} personnes et partis`)) : null,
      `${n === 1 ? '1 élément enregistré' : `${n} éléments enregistrés`}${countries ? ` en ${countries}` : ''}`,
    ].filter(Boolean).join(' · '),
    itemsInTopic: (t) => `Éléments enregistrés en ${t}`, countsOrderShort: (labels) => `Ordre${NB}: ${labels.join(' · ')}.`,
    asOfShort: (d) => `au ${d}`, deadlineShort: (d) => `échéance ${d}`, dueShort: (d) => `échéance ${d}`,
    juryRatio: (k, n, v) => `${k} / ${n} ${v}`,
    chainHeading: 'Fondé sur, par ordre chronologique', chainEvidence: 'Preuve', chainPassed: 'Échue', chainAwaiting: 'En attente',
    chainStatedIn: (t) => `Énoncée dans ${t}`,
    pendingMeaning: 'Pas encore arrivée à échéance, et aucun résultat à enregistrer pour l’instant.',
    evLine: (kind, publisher, title, date, locator) => `${kind}, ${publisher} — ${title} (${date ? `publié le ${date}, ` : ''}${locator}).`,
    whereDoc: (title, locator) => `Document${NB}: ${title}, ${locator}.`,
    whereMeta: (who, date, language) => `Auteur${NB}: ${who} · Date${NB}: ${date} · Langue d’origine${NB}: ${language}.`,
    reviewer: 'Évaluateur', verdictCol: 'Verdict', humanEditor: 'Éditeur humain', confirmedOnShort: (d) => `Confirmé le ${d}`,
    histFirst: (v) => `Verdict publié pour la première fois${NB}: ${v}`, histChanged: (a, b) => `Verdict modifié par une personne${NB}: ${a} → ${b}`,
    histSame: (v) => `Verdict confirmé à nouveau par une personne${NB}: ${v}`, histMajority: (v) => `Verdict publié sur la majorité du jury d’IA${NB}: ${v}`,
    correctionsLead: (a) => `Liste chronologique des modifications et des éléments retirés des archives. Pour demander une correction, écrivez à ${a}. Merci d’indiquer le numéro de l’élément.`,
    changedFromTo: (a, b) => `Verdict modifié ${elide('de', a)} en ${b}.`, republished: (v) => `Publié à nouveau${NB}; verdict inchangé${NB}: ${v}.`,
    republishedPlain: 'Publié à nouveau.', itemWithdrawn: (id) => `Élément ${id} (retiré)`,
    contents: 'Sommaire',
  },
};

// ------------------------------------------------------------------ helpers

// The same characters the schema treats as blank (db/schema.sql, "Not blank").
const BLANK_CHARS = [32, 9, 10, 11, 12, 13, 133, 160, 173, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200,
  8201, 8202, 8203, 8204, 8205, 8232, 8233, 8239, 8287, 8288, 12288, 65279];
const present = (s) => typeof s === 'string' && [...s].some((ch) => !BLANK_CHARS.includes(ch.codePointAt(0)));

/** Escapes text for HTML element content and quoted attribute values. */
export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Only http(s) addresses become links. */
export function safeUrl(url) {
  if (typeof url !== 'string') return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function urlCell(url) {
  const href = safeUrl(url);
  if (!href) return esc(url ?? '');
  // Link to the normalised address; show the address exactly as recorded.
  return `<a class="mono" href="${esc(href)}">${esc(url)}</a>`;
}

/**
 * A text archived from the Légifrance API: its JSON behind a public /jorf/id/ page. Same test as
 * isLegifranceSource in src/legifrance.js, repeated here so the generator does not load the
 * fetch and AI modules. The site says where it comes from (source-rule.md, Légifrance section).
 */
function isLegifrance(source) {
  return source?.media_type === 'application/json'
    && typeof source.url === 'string' && source.url.startsWith('https://www.legifrance.gouv.fr/jorf/id/');
}

/** Publisher as shown: the Légifrance label for its texts, the recorded publisher otherwise. */
function publisherOf(source, lang) {
  return isLegifrance(source) ? T[lang].legifrance : source.publisher;
}

// Site v3 (design/site-v3-stitch-fidelity.md G11): Stitch's 14 px SVG squares, copied as drawn. Three looks: the
// swatch (hue fill, dark stroke), the chip square (no fill, dark stroke) and the jury icon (no fill, text colour).
const HUE = { unverifiable: '#D8D4CA', pending: '#F1EFEA', to_evaluate: '#E9D7A6', came_true: '#ABC7E3', partly_came_true: '#C8BFE2', not_came_true: '#DBC2B0' };
const MOTIF = {
  unverifiable: [[2, 4, 12, 4], [2, 7, 12, 7], [2, 10, 12, 10]],
  pending: [],
  to_evaluate: [[4, 4], [10, 4], [7, 7], [4, 10], [10, 10]],
  came_true: [[2, 6, 6, 2], [2, 12, 12, 2], [8, 12, 12, 8]],
  partly_came_true: [[4, 2, 4, 12], [7, 2, 7, 12], [10, 2, 10, 12]],
  not_came_true: [[2, 2, 12, 12], [6, 2, 12, 8], [2, 6, 8, 12]],
};
function square(v, fill, ink) {
  const marks = MOTIF[v].map((p) => (p.length === 2
    ? `<circle cx="${p[0]}" cy="${p[1]}" r="1" fill="${ink}"/>`
    : `<line x1="${p[0]}" y1="${p[1]}" x2="${p[2]}" y2="${p[3]}" stroke="${ink}" stroke-width="1"/>`)).join('');
  return `<svg class="swatch" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="0.5" y="0.5" width="13" height="13" fill="${fill}" stroke="${ink}" stroke-width="1"/>${marks}</svg>`;
}

/** A 14 px square in the verdict's hue and pattern. Always next to a written label. */
function swatch(v) {
  return square(v, HUE[v], '#1C1C1A');
}

/** The jury member's icon (I5): the pattern of its vote, drawn in the text colour, no hue. */
function voteIcon(v) {
  return square(v, 'none', 'currentColor');
}

/** The verdict chip (item page and method page): full hue, no border, the pattern square unfilled. */
function chip(verdict, lang) {
  return `<span class="verdict" data-v="${verdict}">${square(verdict, 'none', '#1C1C1A')}<span>${esc(T[lang].v[verdict])}</span></span>`;
}

/** The verdict tag on cards, rows, legends: swatch and muted label, 4 px apart. */
function verdictTag(v, lang) {
  return `<span class="vtag" data-v="${v}">${swatch(v)}<span>${esc(T[lang].v[v])}</span></span>`;
}

/** Our own text in two languages: shown only when both exist, so both sites say the same (principle 3). */
function pair(obj, key, lang) {
  return present(obj[`${key}_fr`]) && present(obj[`${key}_en`]) ? obj[`${key}_${lang}`] : null;
}

/** A translation of quoted text into the page language; none when the original is already in it. */
function translationOf(obj, originalLang, key, lang) {
  if (originalLang === lang) return null;
  const t = obj[`${key}_${lang}`];
  return present(t) ? t : null;
}

function fmt(d, lang) {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return `${lang === 'fr' && day === 1 ? '1er' : day}${NB}${T[lang].m[m - 1]} ${y}`;
}

function lowerFirst(s) {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function countryName(code, lang) {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

function languageName(code, lang) {
  try {
    return new Intl.DisplayNames([lang], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}

/** ia.md: name lower-cased, accents removed, non-letters → "-". */
export function slugify(name) {
  const s = String(name)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
  return s || 'subject';
}

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The site's labels, for the test that every code of the lookup lists has one. */
export { T as SITE_LABELS };
/** The site's own date formats, so the desk's withdrawal preview (design/desk-admin.md §5) cannot drift from the site. */
export { fmt as siteDate, fmtShort as siteShortDate };

const byLabel = (lang) => (a, b) => a.localeCompare(b, lang);

// ------------------------------------------------------------------ reading the ledger

/**
 * Every ledger entry, oldest first, with everything that must not be published already
 * removed by the query. `snapshot` is null whenever it must not be shown.
 */
export function readLedger(db) {
  const rows = db
    .prepare(
      `SELECT p.id, p.claim_id, p.status, p.confirmed_at,
              CASE WHEN p.status = 'withdrawn' THEN p.note_fr END AS note_fr,
              CASE WHEN p.status = 'withdrawn' THEN p.note_en END AS note_en,
              CASE WHEN p.status = 'published'
                    AND (SELECT c.status FROM current_publications c WHERE c.claim_id = p.claim_id) = 'published'
                    AND NOT EXISTS (
                      SELECT 1 FROM publications n
                      WHERE n.claim_id = p.claim_id AND n.status = 'withdrawn'
                        AND n.id = (SELECT min(m.id) FROM publications m WHERE m.claim_id = p.claim_id AND m.id > p.id))
                   THEN p.snapshot END AS snapshot,
              (p.id = (SELECT c.id FROM current_publications c WHERE c.claim_id = p.claim_id)) AS is_current
       FROM publications p
       ORDER BY p.id`
    )
    .all();
  return rows.map((r) => ({
    id: Number(r.id),
    claimId: Number(r.claim_id),
    status: r.status,
    note: r.status === 'withdrawn' ? { fr: r.note_fr, en: r.note_en } : null,
    date: r.confirmed_at.slice(0, 10),
    isCurrent: Boolean(r.is_current),
    snap: r.snapshot === null ? null : JSON.parse(r.snapshot),
  }));
}

/** Codes are never shown raw (ia.md): a code without a label in both languages stops the build. */
function checkLabels(s, entryId) {
  if (!SNAPSHOT_FORMATS.has(s.format)) {
    throw new Error(`Ledger entry ${entryId}: snapshot shape ${JSON.stringify(s.format ?? null)} is not one this code can show. Nothing was written.`);
  }
  // Shape 1 has no native name, shape 2 has one, shape 3 may (it is shape 2 with second_origin, the name when there is one).
  if (s.format !== 3 && (s.format === 2) !== present(s.subject.name_native)) {
    throw new Error(`Ledger entry ${entryId}: a shape ${s.format} snapshot ${s.format === 2 ? 'without' : 'with'} subject.name_native. Nothing was written.`);
  }
  if ((s.format === 3) !== (s.second_origin != null)) {
    throw new Error(`Ledger entry ${entryId}: a shape ${s.format} snapshot ${s.format === 3 ? 'without' : 'with'} second_origin. Nothing was written.`);
  }
  const need = [
    ['d', 'domain', s.claim.domain], ['ty', 'type', s.claim.type], ['verif', 'verifiability', s.claim.verifiability],
    ['v', 'verdict', s.verdict.verdict], ['sk', 'subject kind', s.subject.kind], ['kind', 'source kind', s.origin.kind],
    ...(s.second_origin ? [['kind', 'source kind', s.second_origin.kind]] : []),
    ...(s.evidence || []).map((e) => ['kind', 'source kind', e.kind]),
    ...(s.jury || []).map((j) => ['v', 'verdict', j.verdict]),
  ];
  for (const [table, what, code] of need) {
    for (const lang of LANGS) {
      if (!Object.hasOwn(T[lang][table], code)) {
        throw new Error(`Ledger entry ${entryId}: unknown ${what} "${code}" has no ${lang} label. Nothing was written.`);
      }
    }
  }
  if (s.claim.deadline_basis !== null && !['stated', 'inferred'].includes(s.claim.deadline_basis)) {
    throw new Error(`Ledger entry ${entryId}: unknown deadline basis "${s.claim.deadline_basis}". Nothing was written.`);
  }
}

/** The current published set and every claim's history, from the ledger. */
function model(db) {
  const entries = readLedger(db);
  const claims = new Map(); // claim id → { id, entries, current }
  for (const e of entries) {
    if (!claims.has(e.claimId)) claims.set(e.claimId, { id: e.claimId, entries: [] });
    const c = claims.get(e.claimId);
    c.entries.push(e);
    if (e.isCurrent) c.current = e;
  }
  const items = [];
  const subjectSource = new Map(); // subject id → [entry id, subject] of its newest current entry
  const originSource = new Map(); // origin.id → [entry id, origin] of its newest current entry
  for (const c of claims.values()) {
    if (c.current.status !== 'published') continue;
    const s = c.current.snap;
    const it = {
      id: s.claim.id,
      snap: s,
      entryId: c.current.id,
      confirmed: c.current.date,
      s: s.subject.id,
      type: s.claim.type,
      domain: s.claim.domain,
      said: s.claim.said_on,
      deadline: s.claim.deadline,
      basis: s.claim.deadline_basis,
      verif: s.claim.verifiability,
      verdict: s.verdict.verdict,
      lang: s.claim.lang,
      q: s.claim.quote_original,
      fr: translationOf(s.claim, s.claim.lang, 'quote', 'fr'),
      en: translationOf(s.claim, s.claim.lang, 'quote', 'en'),
      role_fr: pair(s.claim, 'speaker_role', 'fr'),
      role_en: pair(s.claim, 'speaker_role', 'en'),
      sum_fr: pair(s.verdict, 'summary', 'fr'),
      sum_en: pair(s.verdict, 'summary', 'en'),
      // "What is missing" travels with the item only for "to_evaluate" (ia.md, index.json).
      oq_fr: s.verdict.verdict === 'to_evaluate' ? pair(s.verdict, 'open_question', 'fr') : null,
      oq_en: s.verdict.verdict === 'to_evaluate' ? pair(s.verdict, 'open_question', 'en') : null,
      src: s.origin.id,
      evidence: s.evidence || [],
    };
    items.push(it);
    const prev = subjectSource.get(it.s);
    if (!prev || prev[0] < c.current.id) subjectSource.set(it.s, [c.current.id, s.subject]);
    const prevSrc = originSource.get(it.src);
    if (!prevSrc || prevSrc[0] < c.current.id) originSource.set(it.src, [c.current.id, s.origin]);
  }
  const sources = new Map(); // origin.id → the origin as in its newest current entry
  for (const [id, [, o]] of originSource) sources.set(id, o);
  for (const c of claims.values()) for (const e of c.entries) if (e.snap) checkLabels(e.snap, e.id);
  items.sort((a, b) => a.id - b.id);
  const subjects = new Map();
  for (const [id, [, s]] of subjectSource) {
    subjects.set(id, { id, name: s.name, name_native: s.name_native ?? null, kind: s.kind, country: s.country, slug: slugify(s.name), wikidata_id: s.wikidata_id });
  }
  return { claims, items, subjects, sources };
}

function counts(list) {
  const c = { total: list.length };
  for (const v of VERDICTS) c[v] = 0;
  for (const it of list) c[it.verdict]++;
  return c;
}

// ------------------------------------------------------------------ page parts
//
// Site v3 (design/site-v3-stitch-fidelity.md): the look of the founder's Stitch drafts, with our content and our
// rules. Everything below reads the model built above and changes nothing in it.

const subjectDir = (s) => `${s.id}-${s.slug}`;
// Founder 2026-12-08 (site-v3 H22): the balance splits as the counters do. Left of the line, To be verified (read
// left to right, To be assessed next to the line); right of it, Verified (Came true next to the line).
const LEFT = ['pending', 'to_evaluate'];
const RIGHT = ['came_true', 'partly_came_true', 'not_came_true', 'unverifiable'];

/** Search text: lower case, accents removed (the page script folds the reader's words the same way). */
const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Short dates (Stitch): "3 Apr 2027", « 1er avr. 2027 ». */
function fmtShort(d, lang) {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return `${lang === 'fr' && day === 1 ? '1er' : day}${NB}${T[lang].mShort[m - 1]} ${y}`;
}

/**
 * Review state of a ledger entry (D15). Only an explicit `reviewed: false` says "not reviewed". readLedger sets no
 * such field before B1, which is true today: confirm() in src/ledger.js, the only writer, needs a person.
 */
const isReviewed = (entry) => entry.reviewed !== false;
/** The claim (its ledger entries) an item was built from: the one whose current entry it is. */
const claimIndex = new WeakMap();
function claimOf(m, it) {
  if (!claimIndex.has(m)) claimIndex.set(m, new Map([...m.claims.values()].map((c) => [c.current.id, c])));
  return claimIndex.get(m).get(it.entryId);
}
const currentEntry = (m, it) => claimOf(m, it).current;

/**
 * v3 risk 6: Stitch has no review mark, and today every entry is confirmed by a person. An entry that is not
 * reviewed says so in the card's type line and the row's bottom line, the slots the v3 spec names.
 */
function reviewNote(entry, lang) {
  return isReviewed(entry) ? '' : ` · <span class="review">${T[lang].notReviewed}</span>`;
}

/** Header row 2 (G5): the newest ledger date, and how many items were first published that day and still are. */
function freshness(m) {
  let newest = '';
  for (const c of m.claims.values()) for (const e of c.entries) if (e.date > newest) newest = e.date;
  let added = 0;
  for (const c of m.claims.values()) if (c.entries[0].date === newest && c.current.status === 'published') added++;
  return { newest, added };
}

/** Subject kinds as Stitch words them: short in the home filter, long in the people list; others as recorded. */
const kindShort = (k, lang) => T[lang].skShort[k] || T[lang].sk[k];
const kindLong = (k, lang) => T[lang].skLong[k] || T[lang].sk[k];

/**
 * Every page but Language choice (G1–G9). `m` is the model; the method and rules pages are built without it, so their
 * header shows no date. `home`: the Home page (tagline in the header, no "← Home", no footer rule). `log`: the
 * corrections link reads "Change log →" (Home, Person, Topic, Item) instead of "Corrections →" (G6).
 */
function shell({ lang, path, title, body, view = null, attrs = '', m = null, home = false, log = false }) {
  const L = T[lang];
  const up = '../'.repeat(path.length);
  const other = lang === 'fr' ? 'en' : 'fr';
  const otherPath = [other, ...path.slice(1)].join('/') + '/';
  let fresh = '';
  if (m) {
    const { newest, added } = freshness(m);
    if (newest) fresh = `<time datetime="${newest}">${fmtShort(newest, lang)}</time>${added ? ` · ${L.addedShort(added)}` : ''}`;
  }
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="${up}assets/kanverify.css">
<script src="${up}assets/site.js"></script>
</head>
<body data-root="${up}">
<div class="frame">

<header class="site-header">
  <div class="head-1">
    <div class="head-brand"><a class="brand" href="${up}${lang}/"${home ? ' aria-current="page"' : ''}>KANVERIFY</a>${home ? '' : `<a class="back" href="${up}${lang}/">${L.backHome}</a>`}</div>
    <div class="tools">
      <a class="ctl lang" href="${up}${otherPath}" hreflang="${other}" lang="${other}"><span aria-hidden="true">${other.toUpperCase()}</span><span class="visually-hidden">${L.otherLangName}</span></a>
      <button type="button" class="ctl" data-theme-toggle data-label-dark="${esc(L.themeDark)}" data-label-light="${esc(L.themeLight)}" hidden>${L.themeDark}</button>
    </div>
  </div>${home ? `\n  <p class="tagline">${L.tagline}</p>` : ''}
  <div class="head-2">
    <p>${fresh}</p>
    <a href="${up}${lang}/corrections/">${log ? L.changeLog : L.correctionsArrow}</a>
  </div>
</header>

<main${view ? ` data-view="${view}"` : ''}${attrs}>
${body}
</main>

<footer class="site-footer${home ? ' home' : ''}">
  <p class="quiet">${L.quietNote} <a href="${up}${lang}/method/">${L.method}</a></p>
</footer>

</div>
</body>
</html>
`;
}

function claimHref(up, lang, id) {
  return `${up}${lang}/claim/${id}/`;
}

// Founder, decision 0007 addendum: the page is entirely in the reader's language. Typography
// (design/components.md, "Translated quote"): serif = their actual words only; the translation is sans.
// A quote in the other language shows its translation first and the original right under it, labelled, never hidden
// (v3 H17, P11: one accent rule over both, two lines each). Without a translation the original alone, in serif.
function quoteLines(it, cls, lang) {
  const L = T[lang];
  const tr = it[lang];
  if (!tr) return `<span class="${cls}-quote" lang="${esc(it.lang)}">${esc(it.q)}</span>`;
  return (
    `<span class="${cls}-quotes"><span class="${cls}-translated" lang="${lang}"><span class="visually-hidden">${L.transl}${L.colon}</span>${esc(tr)}</span>` +
    `<span class="${cls}-original"><span class="label-inline">${esc(L.original(languageName(it.lang, lang)))}${L.colon}</span><span lang="${esc(it.lang)}">${esc(it.q)}</span></span></span>`
  );
}

/** "Deadline 13 May 2027, stated" (the reason of a Pending card or row without a summary). */
function deadlineText(it, lang) {
  const L = T[lang];
  return `${L.deadline} ${fmt(it.deadline, lang)}, ${it.basis === 'inferred' ? L.inferred : L.stated}`;
}

/**
 * The reason under a verdict tag, two muted lines (H18, H19, P10): what is missing for To be assessed, else the
 * summary; a Pending item without a summary gives its deadline, or "No deadline", so the tag is never alone.
 */
function reasonLine(it, cls, lang) {
  const L = T[lang];
  const oq = it[`oq_${lang}`];
  const sum = it[`sum_${lang}`];
  let text = null;
  if (it.verdict === 'to_evaluate' && oq) text = oq;
  else if (sum) text = sum;
  else if (it.verdict === 'pending') text = it.deadline ? deadlineText(it, lang) : L.noDeadline;
  return text ? `<span class="${cls}-summary">${esc(text)}</span>` : '';
}

/** "A, p. 3, B and C": the last two joined by the page language's "and". */
const joinAnd = (parts, lang) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')}${T[lang].andLast}${parts.at(-1)}`);

/** An open row (P12): one "Based on" sentence, then deadline and confirmation left, the item link right. */
function rowBody(it, lang, up, m) {
  const L = T[lang];
  const src = m.sources.get(it.src);
  const parts = [`<span lang="${esc(src.lang)}">${esc(src.title)}</span>, ${esc(it.snap.claim.source_locator)}`];
  for (const e of it.evidence) {
    const pub = isLegifrance(e) ? esc(L.legifrance) : `<span lang="${esc(e.lang)}">${esc(e.publisher)}</span>`;
    parts.push(`<span lang="${esc(e.lang)}">${esc(e.title)}</span> (${pub}${e.published_on ? `, ${fmtShort(e.published_on, lang)}` : ''})`);
  }
  if (!it.evidence.length && it.verif !== 'measurable') parts.push(`${L.wording} (${lowerFirst(L.verif[it.verif])})`);
  // To be assessed shows what is missing closed; its summary, when there is one, is the panel's second line.
  const extra = it.verdict === 'to_evaluate' && it[`oq_${lang}`] && it[`sum_${lang}`] ? `<p class="muted">${esc(it[`sum_${lang}`])}</p>` : '';
  const deadline = it.deadline ? `${L.deadlineColon(fmt(it.deadline, lang))}${it.basis === 'inferred' ? ` (${L.inferred})` : ''}` : L.noDeadline;
  const entry = currentEntry(m, it);
  const by = isReviewed(entry) ? L.confirmedOn(fmt(it.confirmed, lang)) : `<span class="review">${L.notReviewed}</span>`;
  return `<div class="row-body"><p>${L.basedOnColon}${joinAnd(parts, lang)}.</p>${extra}` +
    `<div class="row-foot"><span class="muted">${deadline} · ${by}</span><a href="${claimHref(up, lang, it.id)}">${L.fullRecordItem(it.id)}</a></div></div>`;
}

/**
 * A row (P9–P13, T7): a native <details>, works without JavaScript. Closed: who (topic page), the quote, the tag and
 * the reason. data-* attributes are what the page script filters on. `open`: the first row of the page.
 */
function row(it, lang, up, m, showWho, open = false) {
  const s = m.subjects.get(it.s);
  const who = showWho ? `<span class="row-who">${nameHtml(s.name, s.name_native, s.country)} · ${esc(countryName(s.country, lang))}</span>` : '';
  return (
    `<li data-verdict="${it.verdict}" data-domain="${it.domain}" data-country="${esc(s.country)}"><details class="row" id="r-${it.id}"${open ? ' open' : ''}><summary><span class="row-text">${who}${quoteLines(it, 'row', lang)}` +
    `${verdictTag(it.verdict, lang)}${reasonLine(it, 'row', lang)}</span></summary>${rowBody(it, lang, up, m)}</details></li>`
  );
}

/** A home card (H15–H20): name and date, the quote, then tag, type line and reason pinned to the bottom. */
function card(it, lang, up, m, hidden) {
  const L = T[lang];
  const s = m.subjects.get(it.s);
  const words = fold([s.name, s.name_native ?? '', L.d[it.domain], it[lang] || '', it.q].join(' '));
  return (
    `<li id="c-${it.id}" data-country="${esc(s.country)}" data-kind="${s.kind}" data-domain="${it.domain}" data-q="${esc(words)}"${hidden ? ' hidden' : ''}>` +
    `<a class="card" href="${claimHref(up, lang, it.id)}"><span class="card-head"><span class="card-who">${nameHtml(s.name, s.name_native, s.country)}</span><time class="card-date" datetime="${it.said}">${fmtShort(it.said, lang)}</time></span>` +
    `${quoteLines(it, 'card', lang)}<span class="card-foot">${verdictTag(it.verdict, lang)}<span class="card-sub">` +
    `<span class="card-meta">${L.ty[it.type]} · ${esc(L.d[it.domain])}${reviewNote(currentEntry(m, it), lang)}</span>${reasonLine(it, 'card', lang)}</span></span></a></li>`
  );
}

/**
 * The three counters (H2, H3; founder 2026-12-08): Logged = every item; Verified = came true, partly, did not, and
 * unverifiable; To be verified = pending and to be assessed. So Logged = Verified + To be verified. From counts().
 */
function threeCounts(c) {
  return {
    logged: c.total,
    verified: c.came_true + c.partly_came_true + c.not_came_true + c.unverifiable,
    toVerify: c.pending + c.to_evaluate,
  };
}

function counters(c, lang) {
  const L = T[lang];
  const k = threeCounts(c);
  const cell = (key, n, label) => `<div class="counter" data-count="${key}"><span class="n">${n}</span><span>${label}</span></div>`;
  return `<div class="counters" role="group" aria-label="${esc(L.countsAria)}">${cell('logged', k.logged, L.cLogged)}${cell('verified', k.verified, L.cVerified)}${cell('to-verify', k.toVerify, L.cToVerify)}</div>`;
}

/** Six counts as text (topic bars, and hidden on the other charts): figures for the eye, the sentence for a screen reader. */
function countsText(c, lang) {
  const L = T[lang];
  return `<span class="ctext"><span aria-hidden="true">${VERDICTS.map((v) => c[v]).join(' · ')}</span>` +
    `<span class="visually-hidden">${VERDICTS.map((v) => `${esc(L.v[v])} ${c[v]}`).join(', ')}</span></span>`;
}

const halfTotal = (c, side) => side.reduce((n, v) => n + c[v], 0);

/** H11: "{left total} / {right total}" for the eye; the six counts stay as text for a screen reader. */
function ratioText(c, lang) {
  const L = T[lang];
  return `<span class="ctext"><span aria-hidden="true">${halfTotal(c, LEFT)} / ${halfTotal(c, RIGHT)}</span>` +
    `<span class="visually-hidden">${VERDICTS.map((v) => `${esc(L.v[v])} ${c[v]}`).join(', ')}</span></span>`;
}

/** The legend between two rules (H9, H22): Home in two groups (left and right of the line), Topic one row of six. */
function legend(lang, split) {
  const tags = (vs) => `<div class="legend-g">${vs.map((v) => verdictTag(v, lang)).join('')}</div>`;
  return split ? `<div class="legend">${tags(LEFT)}${tags(RIGHT)}</div>` : `<div class="legend">${tags(VERDICTS)}</div>`;
}

/** One diverging bar (G14). S: the largest half-total of any row in the same chart. */
function bar(c, S) {
  const seg = (v) => (c[v] ? `<span class="seg pat-${v}" style="width:${Number(((c[v] / S) * 100).toFixed(3))}%"></span>` : '');
  return `<span class="bar" aria-hidden="true"><span class="half half-l">${LEFT.map(seg).join('')}</span><span class="half half-r">${RIGHT.map(seg).join('')}</span></span>`;
}

/**
 * Balance rows on one scale (H11, P4, T4). kind: "ratio" (Home: label · bar · ratio), "stack" (Person: label and
 * ratio, bar under), "six" (Topic: label · bar · six counts). rows: [{ label (HTML), c, attrs }].
 */
function balance(rows, lang, kind) {
  const S = Math.max(1, ...rows.map((r) => Math.max(halfTotal(r.c, LEFT), halfTotal(r.c, RIGHT))));
  return `<ul class="brows brows-${kind}">${rows.map(
    (r) => `<li class="brow"${r.attrs || ''}><span class="blabel">${r.label}</span>${kind === 'six' ? countsText(r.c, lang) : ratioText(r.c, lang)}${bar(r.c, S)}</li>`
  ).join('')}</ul>`;
}

/** Items grouped by a key, one balance row per key with at least one item, sorted by label. */
function balanceBy(list, keyOf, labelOf, lang, kind) {
  const by = new Map();
  for (const it of list) {
    const k = keyOf(it);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(it);
  }
  const rows = [...by].map(([k, items]) => ({ text: labelOf(k), label: labelOf(k, true), c: counts(items) }));
  rows.sort((a, b) => a.text.localeCompare(b.text, lang));
  return balance(rows, lang, kind);
}

function rowsHtml(list, lang, up, m, showWho) {
  return list.length
    ? list.map((it, i) => row(it, lang, up, m, showWho, i === 0)).join('\n')
    : `<li><p class="empty">${T[lang].none}</p></li>`;
}

const bySaid = (a, b) => (a.said < b.said ? -1 : a.said > b.said ? 1 : a.id - b.id);
const groupKey = (it) => `${it.src}|${it.role_fr || ''}`;

/**
 * Person page: one group per (origin.id, role), groups by their earliest said_on then key, rows
 * inside by said_on then id. Returns [{ key, items, counts }] for tests too.
 */
function groupItems(list) {
  const g = new Map();
  for (const it of list) {
    const k = groupKey(it);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(it);
  }
  const groups = [...g].map(([key, items]) => ({ key, items: items.sort(bySaid), counts: counts(items) }));
  return groups.sort((a, b) => bySaid(a.items[0], b.items[0]) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** P8: per source document, the serif title left, "Published {date} · {n} items" right; the page's first row open. */
function groupsHtml(list, lang, up, m) {
  const L = T[lang];
  if (!list.length) return `<p class="empty">${L.none}</p>`;
  let first = true;
  return groupItems(list)
    .map(({ key, items, counts: c }) => {
      const src = m.sources.get(items[0].src);
      // A recording is "broadcast"; anything else "published". The record holds no "delivered" (a speech).
      const verb = /^(audio|video)\//.test(src.media_type || '') ? L.groupBroadcast : L.groupPublished;
      const meta = [src.published_on ? verb(`<time datetime="${src.published_on}">${fmtShort(src.published_on, lang)}</time>`) : null,
        `<span class="gcount" data-n="${c.total}">${L.items(c.total)}</span>`].filter(Boolean);
      const rows = items.map((it) => {
        const r = row(it, lang, up, m, false, first);
        first = false;
        return r;
      }).join('');
      return (
        `<section class="group" data-group="${esc(key)}"><div class="group-head"><h2 class="serif-h" lang="${esc(src.lang)}">${esc(src.title)}</h2>` +
        `<p class="muted">${meta.join(' · ')}</p></div><ul class="rows">${rows}</ul></section>`
      );
    })
    .join('\n');
}

const options = (pairs) => pairs.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join('');

// ------------------------------------------------------------------ pages

/** Home (H1–H21). */
function homePage(lang, m) {
  const L = T[lang];
  const up = '../';
  const firstDate = (it) => claimOf(m, it).entries[0].date;
  // Newest first publication first; a corrected item does not move up.
  const recent = [...m.items].sort((a, b) => (firstDate(a) < firstDate(b) ? 1 : firstDate(a) > firstDate(b) ? -1 : b.id - a.id));
  const subjectOf = (it) => m.subjects.get(it.s);
  const valuesOf = (values, labelOf) => [...new Set(values)].map((v) => [v, labelOf(v)]).sort((a, b) => a[1].localeCompare(b[1], lang));
  const countries = valuesOf(m.items.map((it) => subjectOf(it).country), (c) => countryName(c, lang));
  const kinds = valuesOf(m.items.map((it) => subjectOf(it).kind), (k) => kindShort(k, lang));
  const topics = valuesOf(m.items.map((it) => it.domain), (d) => L.d[d]);
  const subjects = [...m.subjects.values()].sort((a, b) => a.name.localeCompare(b.name, lang) || a.id - b.id);
  const people = subjects.length
    ? `<ul class="subjects">\n${subjects
        .map((s) => {
          const n = m.items.filter((it) => it.s === s.id).length;
          return `    <li><a href="${up}${lang}/subject/${subjectDir(s)}/">${nameHtml(s.name, s.name_native, s.country)} · ${esc(kindLong(s.kind, lang))} · ${esc(countryName(s.country, lang))} · ${L.items(n)}</a></li>`;
        })
        .join('\n')}\n  </ul>`
    : `<p class="empty">${L.nothing}</p>`;
  const byTopic = balanceBy(m.items, (it) => it.domain, (d, html) => (html ? `<a href="${up}${lang}/topic/${d}/">${esc(L.d[d])}</a>` : L.d[d]), lang, 'ratio');
  const byCountry = balanceBy(m.items, (it) => subjectOf(it).country, (c, html) => (html ? esc(countryName(c, lang)) : countryName(c, lang)), lang, 'ratio');
  const body = `<div class="page">
  <h1 class="visually-hidden">${L.homeH1}</h1>

  ${counters(counts(m.items), lang)}

  <form class="filters" id="filters" role="search" data-of="${esc(L.shownOf('{k}', '{n}'))}">
    <label class="field f-search"><span class="field-l">${L.search}</span><input type="search" name="q" placeholder="${esc(L.searchHint)}" autocomplete="off"></label>
    <label class="field"><span class="field-l">${L.country}</span><select name="country"><option value="">${L.allCountries}</option>${options(countries)}</select></label>
    <label class="field"><span class="field-l">${L.kindLabel}</span><select name="kind"><option value="">${L.allKinds}</option>${options(kinds)}</select></label>
    <label class="field f-topic"><span class="field-l">${L.topic}</span><select name="domain"><option value="">${L.allTopics}</option>${options(topics)}</select></label>
  </form>
  <p class="visually-hidden" id="shown" aria-live="polite"></p>

  <section class="balance-sec" aria-labelledby="h-balance">
    <div class="sec-head">
      <div class="sec-title"><h2 id="h-balance">${L.balance}</h2><p class="muted" id="balance-sub" data-sub-domain="${esc(L.balanceSubTopic)}" data-sub-country="${esc(L.balanceSubCountry)}">${L.balanceSubTopic}</p></div>
      <div class="group-by" role="group" aria-label="${esc(L.groupBy)}"><button type="button" data-group-by="domain" aria-pressed="true">${esc(L.byTopic)}</button><button type="button" data-group-by="country" aria-pressed="false">${esc(L.byCountry)}</button></div>
    </div>
    ${legend(lang, true)}
    <div data-grouping="domain">${byTopic}</div>
    <div data-grouping="country" hidden>${byCountry}</div>
  </section>

  <section class="recent-sec" aria-labelledby="h-recent">
    <div class="sec-head baseline"><h2 id="h-recent">${L.recent}</h2><p class="muted">${L.recentSub}</p></div>
    ${recent.length ? `<ol class="cards" id="cards">\n${recent.map((it, i) => card(it, lang, up, m, i >= 6)).join('\n')}\n    </ol>` : `<p class="empty">${L.nothing}</p>`}
  </section>

  <section class="people-sec" aria-labelledby="h-people">
    <h2 id="h-people">${L.people}</h2>
    ${people}
  </section>
</div>`;
  return shell({ lang, path: [lang], title: L.homeTitle, body, view: 'home', m, home: true, log: true });
}

/** Person (P1–P13). */
function subjectPage(lang, m, s) {
  const L = T[lang];
  const path = [lang, 'subject', subjectDir(s)];
  const up = '../'.repeat(path.length);
  const mine = m.items.filter((it) => it.s === s.id);
  const c = counts(mine);
  const byDomain = new Map();
  for (const it of mine) byDomain.set(it.domain, (byDomain.get(it.domain) || 0) + 1);
  const doms = [...byDomain.keys()].sort((a, b) => L.d[a].localeCompare(L.d[b], lang));
  const asOf = mine.reduce((d, it) => (it.confirmed > d ? it.confirmed : d), '');
  const documents = new Set(mine.map((it) => it.src)).size;
  // P3: the documents' titles, each once, in the order of the groups below.
  const titles = [];
  for (const g of groupItems(mine)) {
    const src = m.sources.get(g.items[0].src);
    const t = `<span lang="${esc(src.lang)}">${esc(src.title)}</span>`;
    if (!titles.includes(t)) titles.push(t);
  }
  const vButtons = VERDICTS.map(
    (v) => `<button type="button" class="fbtn" data-verdict="${v}" aria-pressed="false"${c[v] ? '' : ' disabled'}><span class="fbtn-l">${swatch(v)}<span>${esc(L.v[v])}</span></span><span class="n">${c[v]}</span></button>`
  ).join('');
  const tButtons = [`<button type="button" class="chip-btn" data-domain="" aria-pressed="true">${esc(L.allN(mine.length))}</button>`]
    .concat(doms.map((d) => `<button type="button" class="chip-btn" data-domain="${d}" aria-pressed="false">${esc(L.d[d])} <span class="n">${byDomain.get(d)}</span></button>`))
    .join('');
  const body = `<div class="page">
  <section class="identity" aria-labelledby="h-name">
    <h1 id="h-name">${nameHtml(s.name, s.name_native, s.country)}</h1>
    <p class="muted">${L.sk[s.kind]} · ${esc(countryName(s.country, lang))} · ${L.items(mine.length)} · ${L.asOf(`<time datetime="${asOf}">${fmt(asOf, lang)}</time>`)}</p>
    <p class="prose">${L.coverageDocs(mine.length, documents, titles.join(', '), esc(s.name))}</p>
  </section>

  ${counters(c, lang)}

  <div class="person-grid">
    <aside class="side">
      <div class="side-top">
        <div class="sec-title"><h2 id="h-balance">${L.balance}</h2><p class="muted">${L.balanceSubPerson}</p></div>
        ${balanceBy(mine, (it) => it.domain, (d) => esc(L.d[d]), lang, 'stack')}
        <div class="vfilters" id="vfilters" role="group" aria-label="${esc(L.filterVerdict)}">${vButtons}</div>
        <p class="muted">${L.notScore}</p>
      </div>
      <section class="tfilters" id="tfilters" aria-labelledby="h-topics">
        <h2 id="h-topics">${L.topics}</h2>
        <div class="chips" role="group" aria-label="${esc(L.filterTopic)}">${tButtons}</div>
      </section>
    </aside>

    <section class="main-col" aria-labelledby="h-items">
      <h2 id="h-items" class="visually-hidden">${L.itemsBySource}</h2>
      <div id="rows" data-of="${esc(L.shownOf('{k}', '{n}'))}">
${groupsHtml(mine, lang, up, m)}
      </div>
    </section>
  </div>
</div>`;
  return shell({ lang, path, title: `${s.name} — KANVERIFY`, body, view: 'subject', attrs: ` data-subject="${s.id}"`, m, log: true });
}

function redirectPage(lang, s) {
  const L = T[lang];
  const target = `../${subjectDir(s)}/`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<link rel="canonical" href="${esc(target)}">
<title>${esc(s.name)} — KANVERIFY</title>
</head>
<body>
<p>${L.redirectNote} <a href="${esc(target)}">${esc(s.name)}</a></p>
</body>
</html>
`;
}

/** Topic (T1–T8). */
function topicPage(lang, m, domain) {
  const L = T[lang];
  const path = [lang, 'topic', domain];
  const up = '../'.repeat(path.length);
  const inTopic = m.items.filter((it) => it.domain === domain);
  const domainCount = (d) => m.items.filter((it) => it.domain === d).length;
  const chips = [...DOMAINS]
    .filter((d) => d === domain || domainCount(d) > 0)
    .sort((a, b) => domainCount(b) - domainCount(a) || L.d[a].localeCompare(L.d[b], lang)) // T2: most items first, as in Stitch
    .map((d) => `<li><a href="${up}${lang}/topic/${d}/"${d === domain ? ' aria-current="page"' : ''}>${esc(L.d[d])} <span class="n">${domainCount(d)}</span></a></li>`)
    .join('');
  const byName = (a, b) => a.name.localeCompare(b.name, lang) || a.id - b.id;
  const withItems = [...m.subjects.values()].sort(byName)
    .map((s) => ({ s, c: counts(inTopic.filter((it) => it.s === s.id)) }))
    .filter((p) => p.c.total > 0);
  const countries = [...new Set(withItems.map((p) => p.s.country))]
    .map((c) => [c, countryName(c, lang)])
    .sort((a, b) => a[1].localeCompare(b[1], lang));
  const across = new Intl.ListFormat(lang, { type: 'conjunction' }).format(countries.map(([, n]) => n));
  const sub = L.topicSub(withItems.length, withItems.every((p) => p.s.kind === 'person'), inTopic.length, across);
  const bars = withItems.length
    ? balance(withItems.map((p, i) => ({
        c: p.c,
        attrs: ` data-country="${esc(p.s.country)}" data-items="${p.c.total}" data-i="${i}"`,
        label: `<a href="${up}${lang}/subject/${subjectDir(p.s)}/">${nameHtml(p.s.name, p.s.name_native, p.s.country)} · ${esc(countryName(p.s.country, lang))}</a>`,
      })), lang, 'six')
    : '';
  const listed = [...inTopic].sort((a, b) => {
    const sa = m.subjects.get(a.s);
    const sb = m.subjects.get(b.s);
    return byName(sa, sb) || (a.said < b.said ? -1 : a.said > b.said ? 1 : a.id - b.id);
  });
  const body = `<div class="page">
  <section class="title-block" aria-labelledby="h-topic">
    <div class="sec-title"><h1 id="h-topic">${esc(L.d[domain])}</h1><p class="muted">${esc(sub)}</p></div>
    ${counters(counts(inTopic), lang)}
  </section>

  <section class="topic-nav" aria-label="${esc(L.topics)}">
    <nav aria-label="${esc(L.topics)}"><ul class="chips">${chips}</ul></nav>
    <div class="controls" id="controls">
      <label class="field"><span class="field-l">${L.country}</span><select id="country"><option value="">${L.allCountries}</option>${options(countries)}</select></label>
      <label class="field"><span class="field-l">${L.order}</span><select id="order"><option value="name">${L.byName}</option><option value="items">${L.byItems}</option></select></label>
    </div>
  </section>

  <section class="bars-sec" aria-labelledby="h-bars">
    <div class="sec-title"><h2 id="h-bars">${L.barsHeading}</h2><p class="muted">${esc(L.countsOrderShort(VERDICTS.map((v) => L.v[v])))}</p></div>
    ${legend(lang, false)}
    ${bars}
  </section>

  <section class="items-sec" aria-labelledby="h-items">
    <h2 id="h-items" class="serif-h">${esc(L.itemsInTopic(L.d[domain]))}</h2>
    <ul class="rows" id="rows">
${rowsHtml(listed, lang, up, m, true)}
    </ul>
  </section>
</div>`;
  return shell({ lang, path, title: `${L.d[domain]} — ${L.topics} — KANVERIFY`, body, view: 'topic', attrs: ` data-domain="${domain}"`, m, log: true });
}

/** The item page's quote block (I3): the translation group first, then the labelled original, 16 px apart. */
function quoteBlock(text, textLang, translation, lang) {
  const L = T[lang];
  const original = `<div class="q-group"><span class="label">${esc(L.original(languageName(textLang, lang)))}</span><blockquote class="quote" lang="${esc(textLang)}"><p>${esc(text)}</p></blockquote></div>`;
  if (!translation) return original;
  return `<div class="q-group translated" lang="${lang}"><span class="label">${L.transl}</span><p>${esc(translation)}</p></div>${original}`;
}

/** An accordion of Full record and the rules box (I12, I15): title and sign; the panel under its left rule. */
function layer(id, title, panel, open = false) {
  return `<details class="layer"${id ? ` id="${id}"` : ''}${open ? ' open' : ''}>
          <summary><span class="t">${title}</span></summary>
          <div class="panel">${panel}</div>
        </details>`;
}

/** Address, retrieval date and fingerprint of a document, as muted lines (I12, I13; principle 2). */
/** Decision 0035: the second media report of the quote, under where it was said (snapshot shape 3). */
function secondOriginHtml(o2, lang) {
  if (!o2) return '';
  const L = T[lang];
  return `<p>${L.alsoReported}${L.colon}${esc(o2.publisher)}${o2.published_on ? `, ${fmt(o2.published_on, lang)}` : ''} · <span lang="${esc(o2.lang)}">${esc(o2.title)}</span></p>${docLines(o2, lang)}`;
}

function docLines(doc, lang) {
  const L = T[lang];
  return `<p class="muted">${L.address}${L.colon}${urlCell(doc.url)}</p>` +
    `<p class="muted">${L.retrieved}${L.colon}${fmt(doc.retrieved_on, lang)}</p>` +
    `<p class="muted">${L.fingerprint}${L.colon}<span class="mono">${esc(doc.sha256)}</span></p>`;
}

/** Item (I1–I19, S1–S6), all states, and the withdrawn page (W1–W4). */
function claimPage(lang, m, claim) {
  const L = T[lang];
  const path = [lang, 'claim', String(claim.id)];
  const up = '../'.repeat(path.length);
  const cur = claim.current;
  const correctionsHref = `${up}${lang}/corrections/`;

  if (cur.status !== 'published') {
    const body = `<article class="page withdrawn">
  <p class="muted">${L.itemNo(claim.id)} · ${L.withdrawnLabel}</p>
  <h1>${L.withdrawnH1}</h1>
  <p class="muted">${L.withdrawnOn(fmt(cur.date, lang))}</p>
  <p class="note">${esc(cur.note[lang])}</p>
  <p><a class="strong" href="${correctionsHref}#entry-${cur.id}">${L.correctionsArrow}</a></p>
</article>`;
    return shell({ lang, path, title: `${L.itemNo(claim.id)} — KANVERIFY`, body, m, log: true }); // Stitch 339: "Change log →"
  }

  const s = cur.snap;
  const c = s.claim;
  const v = s.verdict;
  const subject = m.subjects.get(s.subject.id);
  const subjectHref = `${up}${lang}/subject/${subjectDir(subject)}/`;
  const summary = pair(v, 'summary', lang);
  const openQ = pair(v, 'open_question', lang);
  const role = pair(c, 'speaker_role', lang);
  const criteria = pair(c, 'criteria', lang);
  const evidence = s.evidence || [];
  const reviewed = isReviewed(cur);
  // Only the votes of the round the verdict rests on (record format 11: verdict.based_on_round).
  // Earlier rounds stay in the snapshot but are not shown or counted as this verdict's jury; a
  // verdict that rests on no round (written from the wording alone) shows no jury.
  const jury = (s.jury || []).filter((j) => Number.isInteger(v.based_on_round) && j.round === v.based_on_round);
  const jurors = jurorsOf(m, cur, jury);
  const juryBlock = juryLineHtml(lang, cur, v, jurors);

  // I4: the date after the chip, by verdict. An outcome confirmed on or before the deadline (EA-1, RN-1, SK-1)
  // stands as of the day it was confirmed, not as of a deadline still to come.
  const dl = c.deadline ? `<time datetime="${c.deadline}">${fmtShort(c.deadline, lang)}</time>` : null;
  const early = c.deadline && cur.date <= c.deadline;
  const asOf = early ? `<time datetime="${cur.date}">${fmtShort(cur.date, lang)}</time>` : dl;
  const when = !dl || v.verdict === 'unverifiable' ? ''
    : v.verdict === 'to_evaluate' ? L.deadlineShort(dl) : v.verdict === 'pending' ? L.dueShort(dl) : L.asOfShort(asOf);

  // "Based on, in date order" (I9–I11, S2, S3, S5).
  const o = s.origin;
  let basis;
  if (!evidence.length && c.verifiability !== 'measurable') {
    // S3: the wording itself, one text line, no chain.
    const wording = L.wording.charAt(0).toUpperCase() + L.wording.slice(1);
    basis = `<p>${esc(`${wording} · ${L.verif[c.verifiability]}${c.deadline ? '' : ` · ${lowerFirst(L.noDeadline)}`}`)}</p>`;
  } else if (v.verdict === 'pending' && !evidence.length && c.deadline) {
    // S5: one vertical step, the deadline.
    const detail = c.deadline_basis === 'inferred' ? L.chainInferred : L.chainStatedIn(`<span lang="${esc(o.lang)}">${esc(o.title)}</span>`);
    basis = `<div class="chain-one"><span class="dot" aria-hidden="true"></span><span class="step-l">${L.deadline}</span><span class="step-d">${dl} · ${detail}</span></div>`;
  } else {
    // The chain: said → evidence by published_on → deadline → confirmed, sorted by date (ties in that order);
    // undated evidence after the dated steps. To be assessed ends at the deadline, then "Evidence: Awaiting" when
    // there is none (S2). Labels are plain; the anchors are in Full record.
    const chain = [];
    chain.push({ date: c.said_on, rank: 0, label: L.chainSaid, detail: `${L.kind[o.kind]}, ${c.source_locator}` });
    evidence.forEach((e, i) => {
      chain.push({
        date: e.published_on || null, rank: 1, undated: L.dateNotStated, label: evidence.length > 1 ? L.evidence(i + 1) : L.chainEvidence,
        detail: publisherOf(e, lang), detailLang: isLegifrance(e) ? null : e.lang,
      });
    });
    // The build machine's date: buildSite passes no "today" to item pages, and its call is left as it is (decision 0022).
    const passed = v.verdict === 'to_evaluate' && c.deadline && c.deadline < localToday();
    if (c.deadline) chain.push({ date: c.deadline, rank: 2, label: L.deadline, detail: passed ? L.chainPassed : c.deadline_basis === 'inferred' ? L.chainInferred : L.chainStated });
    if (v.verdict !== 'to_evaluate') {
      chain.push({ date: cur.date, rank: 3, label: reviewed ? L.chainConfirmed : L.chainPublished, detail: reviewed ? L.chainByPerson : L.chainMajority });
    }
    const ordered = chain.filter((x) => x.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.rank - b.rank));
    ordered.push(...chain.filter((x) => !x.date));
    if (v.verdict === 'to_evaluate' && !evidence.length) ordered.push({ label: L.chainEvidence, undated: L.chainAwaiting, waiting: true });
    const steps = ordered.map((x, i) => {
      const when = x.date ? `<time class="step-d" datetime="${x.date}">${fmtShort(x.date, lang)}</time>` : `<span class="step-d">${x.undated}</span>`;
      const detail = x.detail ? `<span class="step-x"${x.detailLang ? ` lang="${esc(x.detailLang)}"` : ''}>${esc(x.detail)}</span>` : '';
      const line = i < ordered.length - 1 ? '<span class="line"></span>' : '';
      return `<li${x.waiting ? ' class="waiting"' : ''}><span class="mark" aria-hidden="true"><span class="dot"></span>${line}</span><span class="step-l">${esc(x.label)}</span>${when}${detail}</li>`;
    });
    basis = `<ol class="chain" style="grid-template-columns:repeat(${ordered.length}, minmax(0, 1fr))">
        ${steps.join('\n        ')}
      </ol>`;
  }

  // Left column (S1, S4): What is missing opens To be assessed, its summary muted under it; otherwise the summary,
  // Pending always (our method's meaning when there is none). An open question shows on any other verdict,
  // Pending included (founder 2026-12-08).
  let lead = '';
  if (v.verdict === 'to_evaluate' && openQ) {
    lead = `\n      <section class="item-sec"><h2 class="serif-h">${L.missing}</h2><p>${esc(openQ)}</p>${summary ? `<p class="muted">${esc(summary)}</p>` : ''}</section>`;
  } else {
    const text = summary || (v.verdict === 'pending' ? L.pendingMeaning : null);
    if (text) lead += `\n      <section class="item-sec"><h2 class="serif-h">${L.summaryH}</h2><p>${esc(text)}</p></section>`;
    if (openQ) lead += `\n      <section class="item-sec"><h2>${L.openQuestion}</h2><p>${esc(openQ)}</p></section>`;
  }

  // Full record (I12, I13): one layer per piece of evidence, the first open, then where it was said.
  const layers = evidence.map((e, i) => {
    const pub = isLegifrance(e) ? esc(L.legifrance) : `<span lang="${esc(e.lang)}">${esc(e.publisher)}</span>`;
    const line = L.evLine(esc(L.kind[e.kind]), pub, `<span lang="${esc(e.lang)}">${esc(e.title)}</span>`, e.published_on ? fmt(e.published_on, lang) : null, esc(e.locator));
    const tr = translationOf(e, e.lang, 'excerpt', lang);
    const origLabel = `<span class="label-inline">${esc(L.original(languageName(e.lang, lang)))}${L.colon}</span>`;
    const excerpt = tr
      ? `<p class="muted"><span class="label-inline">${L.transl}${L.colon}</span><span lang="${lang}">${esc(tr)}</span></p><p class="muted">${origLabel}<span lang="${esc(e.lang)}">${esc(e.excerpt)}</span></p>`
      : `<p class="muted">${e.lang !== lang ? origLabel : ''}<span lang="${esc(e.lang)}">${esc(e.excerpt)}</span></p>`;
    return layer(`ev-${c.id}-${i + 1}`, L.evidence(i + 1), `<p>${line}</p>${excerpt}${docLines(e, lang)}`, i === 0);
  });
  layers.push(layer(`src-${c.id}`, L.whereSaid,
    `<p>${L.whereDoc(`<span lang="${esc(o.lang)}">${esc(o.title)}</span>`, esc(c.source_locator))}</p>` +
    `<p class="muted">${L.whereMeta(`${esc(subject.name)}${role ? `, ${esc(role)}` : ''}`, fmt(c.said_on, lang), esc(languageName(c.lang, lang)))}</p>` +
    `<p class="muted">${L.publishedBy}${L.colon}${esc(o.publisher)}${o.published_on ? `, ${fmt(o.published_on, lang)}` : ''}</p>` +
    `${docLines(o, lang)}${secondOriginHtml(s.second_origin, lang)}<p class="muted">${L.copies}</p>`));

  // Rules box accordions (I15–I18, S6): only those whose content exists.
  const rows = [];
  if (criteria || c.deadline) {
    const basisLine = c.deadline ? `<p class="muted">${c.deadline_basis === 'inferred' ? L.basisInferred(fmt(c.deadline, lang)) : L.basisStated(c.type)}</p>` : '';
    rows.push(layer(null, L.criteria, `${criteria ? `<p>${esc(criteria)}</p>` : ''}<p class="muted">${L.verif[c.verifiability]}</p>${basisLine}`));
  }
  if (jurors.length) {
    // I16: Stitch's three columns; a vote's reasoning is never published (db/schema.sql), so the third is the model:
    // the full recorded id, while the first cell shows the maker's mark and the model's display name.
    const human = reviewed ? `\n              <tr><td>${L.humanEditor}</td><td>${esc(L.v[v.verdict])}</td><td class="muted">${L.confirmedOnShort(fmt(cur.date, lang))}</td></tr>` : '';
    rows.push(layer(`decided-${c.id}`, L.howDecided, `<div class="table-scroll"><table>
            <thead><tr><th scope="col">${L.reviewer}</th><th scope="col">${L.verdictCol}</th><th scope="col">${L.model}</th></tr></thead>
            <tbody>
              ${jurors.map((j) => `<tr><td><span class="juror">${j.mark}<span>${esc(j.label)}</span></span></td><td>${esc(L.v[j.verdict])}</td><td class="muted"><span class="mono">${esc(j.model)}</span> · <span class="mono">${esc(j.prompt_version)}</span></td></tr>`).join('\n              ')}${human}
            </tbody>
          </table></div>`));
  }
  // I18: one plain line per ledger entry, the last in ink.
  const hist = claim.entries;
  const histLines = hist.map((e, i) => {
    const prev = hist[i - 1];
    let sentence = L.publishedLabel;
    if (e.status === 'withdrawn') sentence = L.withdrawnLabel;
    else if (e.snap) {
      const now = L.v[e.snap.verdict.verdict];
      if (!isReviewed(e)) sentence = L.histMajority(now);
      else if (prev?.snap && prev.snap.verdict.verdict !== e.snap.verdict.verdict) sentence = L.histChanged(L.v[prev.snap.verdict.verdict], now);
      else sentence = i === 0 ? L.histFirst(now) : L.histSame(now);
    }
    return `<p${i < hist.length - 1 ? ' class="muted"' : ''}><time datetime="${e.date}">${fmt(e.date, lang)}</time> · ${esc(sentence)}</p>`;
  });
  rows.push(layer(null, L.history, histLines.join('')));

  const body = `<article class="page item">
  <section class="item-head" aria-labelledby="h-item">
    <p class="muted">${L.itemNo(c.id)} · ${L.ty[c.type]} · ${esc(L.d[c.domain])}</p>
    <h1 id="h-item"><a href="${subjectHref}">${nameHtml(subject.name, subject.name_native, subject.country)}</a><span>, ${fmt(c.said_on, lang)}</span></h1>
    <div class="quote-block">${quoteBlock(c.quote_original, c.lang, translationOf(c, c.lang, 'quote', lang), lang)}</div>
    <div class="verdict-area">
      <p class="verdict-line">${chip(v.verdict, lang)}${when ? `<span class="muted">${when}</span>` : ''}</p>
      ${juryBlock}
    </div>
  </section>

  <div class="item-grid">
    <div class="item-main">${lead}
      <section class="item-sec based"><h2>${L.chainHeading}</h2>
      ${basis}
      </section>
    </div>

    <section class="item-record" aria-labelledby="h-record">
      <h2 id="h-record" class="serif-h">${L.fullRecord}</h2>
      <div class="layers">
        ${layers.join('\n        ')}
      </div>
    </section>
  </div>

  <section class="rules-box">${rulesBlock(v, lang, up)}
    <div class="layers">
        ${rows.join('\n        ')}
    </div>
  </section>
</article>`;
  return shell({ lang, path, title: `${L.by(L.ty[c.type], subject.name, fmt(c.said_on, lang))} — KANVERIFY`, body, m, log: true });
}

/**
 * The counted votes as shown (components.md "Juror names and logos"): display name from the recorded id, the maker's
 * mark, A–Z by name then full id. Two members with the same name carry their full id; the same id twice, an unknown
 * provider or a maker without a mark stops the build (every juror shows a logo, or none does). A known maker whose id
 * matches no family is shown by the maker's name, with one warning per build.
 */
function jurorsOf(m, cur, jury) {
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const list = jury.map((j) => {
    let label;
    try {
      label = jurorLabel(j.provider, j.model);
    } catch (error) {
      throw new Error(`Ledger entry ${cur.id}: ${error.message}. Nothing was written.`);
    }
    const model = String(j.model ?? '');
    if (label.fallback && !m.warned.has(`${j.provider} ${model}`)) {
      m.warned.add(`${j.provider} ${model}`);
      console.warn(`Warning: jury provider "${j.provider}" model "${model}" matches no line of the juror name table (src/site-makers.js); shown as "${label.maker}".`);
    }
    const mark = makerMark(m.makers, label.maker);
    if (!mark) {
      throw new Error(`Ledger entry ${cur.id}: no logo for ${label.maker} (${j.provider} ${model}). Every juror shows a logo, or none does (design/components.md "Juror names and logos"). Nothing was written.`);
    }
    return { ...j, model, maker: label.maker, label: label.name, mark };
  }).sort((a, b) => cmp(a.label.toLowerCase(), b.label.toLowerCase()) || cmp(a.label, b.label) || cmp(a.model, b.model)); // A–Z ignoring case: Gemini before GPT
  return list.map((x, i) => {
    const same = list.filter((y) => y.label === x.label);
    if (same.length > 1 && list.some((y, k) => k !== i && y.label === x.label && y.model === x.model)) {
      throw new Error(`Ledger entry ${cur.id}: two jury members with the same model "${x.model}" in one round. Nothing was written.`);
    }
    return { ...x, name: same.length > 1 ? `${esc(x.label)} (<span class="mono">${esc(x.model)}</span>)` : esc(x.label) };
  });
}

/**
 * The jury block under the verdict (I5, I6). A jury that voted as one: one line, "AI jury", each member's icon and
 * company, then "k / n {verdict}". A divided jury: the tally (votes equal to the published verdict; "AI jury" alone
 * when none is), the members, a member that voted otherwise in muted ink. Each vote is written as text for a screen
 * reader. Then the person line, found by comparing the published verdict with the counted votes. Without a counted
 * vote: the person line only. Stops the build on decided_by = 'jury' with no vote for the verdict.
 * Members (components.md "Juror names and logos"): maker's mark · model name · vote pattern, from jurorsOf.
 */
function juryLineHtml(lang, cur, v, jury) {
  const L = T[lang];
  const agree = jury.filter((j) => j.verdict === v.verdict).length;
  if (v.decided_by === 'jury' && agree === 0) {
    throw new Error(`Ledger entry ${cur.id}: decided by the jury, but no counted vote is "${v.verdict}". Nothing was written.`);
  }
  const date = fmt(cur.date, lang);
  const kase = !jury.length ? 'none' : agree === jury.length ? 'confirmed' : agree === 0 ? 'changed' : 'divided';
  const person = `<p class="jury-line">${isReviewed(cur) ? L.juryPerson[kase](date) : L.juryPerson.majority(date)}</p>`;
  if (!jury.length) return `<div class="jury">${person}</div>`;
  const asOne = jury.every((j) => j.verdict === jury[0].verdict);
  const members = jury.map((x) => {
    const dissent = !asOne && x.verdict !== v.verdict;
    return `<li data-v="${x.verdict}"${dissent ? ' class="dissent"' : ''}>${x.mark}<span>${x.name}</span>${voteIcon(x.verdict)}<span class="visually-hidden">${L.juryMember('', esc(L.v[x.verdict]))}</span></li>`;
  });
  if (asOne) {
    return `<div class="jury">
      <div class="jury-row"><span class="jury-h">${L.juryHeading}</span><ul class="jury-members">${members.join('')}</ul><span class="muted">${esc(L.juryRatio(jury.length, jury.length, L.v[jury[0].verdict]))}</span></div>
      ${person}
    </div>`;
  }
  return `<div class="jury">
      <p class="jury-tally">${agree ? esc(L.juryTally(agree, jury.length, L.v[v.verdict])) : L.juryHeading}</p>
      <ul class="jury-members">${members.join('')}</ul>
      ${person}
    </div>`;
}

/** A version's rules page (`<lang>/method/rules-<version>/`), at one rule when an id is given. */
function rulesHref(up, lang, version, id = null) {
  return `${up}${lang}/method/rules-${version}/${id ? `#${id}` : ''}`;
}

/**
 * Decision 0014, v3 I14: at the top of the rules box, "Rules applied, version N", a link to that version's rules page
 * (decision 0014: the rules a verdict was judged by stay reachable), and the rules the verdict was judged by, one muted sentence each in the page's language, in the standard's order, each once. A version or an id the
 * kept standard of that version does not hold stops the build (src/standard.js; confirm() refuses them too).
 */
function rulesBlock(v, lang, up) {
  const ids = Array.isArray(v.rules_applied) ? v.rules_applied : [];
  if (!ids.length) return '';
  const standard = loadStandard(v.rules_version);
  for (const id of ids) if (!standard.rules.has(id)) throw new Error(`rule ${id} is not in the verdict standard ${v.rules_version}`);
  const lines = [...standard.rules.values()].filter((r) => ids.includes(r.id)).map((r) => `<p class="muted" data-rule="${esc(r.id)}">${esc(r[lang])}</p>`);
  return `\n    <div class="rules-head">
      <h2><a href="${rulesHref(up, lang, standard.version)}">${esc(T[lang].rulesApplied(standard.version))}</a></h2>
      ${lines.join('\n      ')}
    </div>`;
}

/** The rules of one version: standards, then rules, each with its id as anchor; a note when a newer version exists. */
function rulesPage(lang, version, built) {
  const L = T[lang];
  const standard = loadStandard(version);
  const current = loadStandard().version;
  const path = [lang, 'method', `rules-${version}`];
  const up = '../'.repeat(path.length);
  const dl = (rules) => `<dl class="rules">
${rules.map((r) => `    <div class="rule" id="${esc(r.id)}"><dt>${esc(r.id)}</dt><dd>${esc(r[lang])}</dd></div>`).join('\n')}
  </dl>`;
  const all = [...standard.rules.values()];
  const newer = version === current ? ''
    : `\n  <p class="muted">${L.rulesNewer(built.has(current) ? `<a href="${up}${lang}/method/rules-${current}/">${esc(L.rulesVersion(current))}</a>` : esc(L.rulesVersion(current)))}</p>`;
  const body = `<div class="page prose method">
  <div class="m-head"><h1>${esc(L.rulesTitle(version))}</h1>
  <p>${L.rulesIntro(esc(version))}</p>${newer}</div>
  <section class="m-sec"><h2>${L.rulesStandards}</h2>
  ${dl(all.filter((r) => r.id.startsWith('ST-')))}</section>
  <section class="m-sec"><h2>${L.rulesRules}</h2>
  ${dl(all.filter((r) => !r.id.startsWith('ST-')))}</section>
</div>`;
  return shell({ lang, path, title: `${L.rulesTitle(version)} — KANVERIFY`, body });
}

/** Corrections (C1–C4): newest first; short date, the item, one sentence. */
function correctionsPage(lang, m) {
  const L = T[lang];
  const path = [lang, 'corrections'];
  const up = '../'.repeat(path.length);
  const changes = [];
  for (const c of m.claims.values()) {
    c.entries.forEach((e, i) => {
      if (i > 0) changes.push({ e, before: c.entries[i - 1] });
    });
  }
  changes.sort((a, b) => b.e.id - a.e.id);
  const what = ({ e, before }) => {
    if (e.status === 'withdrawn') return esc(e.note[lang]);
    const a = before.snap ? before.snap.verdict.verdict : null;
    const b = e.snap ? e.snap.verdict.verdict : null;
    if (a && b && a !== b) return esc(L.changedFromTo(L.v[a], L.v[b]));
    if (a && b) return esc(L.republished(L.v[b]));
    return esc(L.republishedPlain);
  };
  const list = changes.length
    ? `<ol class="corrections">\n${changes
        .map((x) => `  <li id="entry-${x.e.id}"><time datetime="${x.e.date}">${fmtShort(x.e.date, lang)}</time><div><a href="${claimHref(up, lang, x.e.claimId)}">${x.e.status === 'withdrawn' ? L.itemWithdrawn(x.e.claimId) : L.itemNo(x.e.claimId)}</a><p>${what(x)}</p></div></li>`)
        .join('\n')}\n</ol>`
    : `<p class="empty">${L.noCorrections}</p>`;
  const body = `<div class="page column">
  <section class="page-head">
    <h1>${L.corrections}</h1>
    <p class="muted">${L.correctionsLead(`<a href="mailto:${CORRECTIONS_EMAIL}">${CORRECTIONS_EMAIL}</a>`)}</p>
  </section>
  ${list}
</div>`;
  return shell({ lang, path, title: `${L.corrections} — KANVERIFY`, body, m });
}

/**
 * Method (M1–M5): our text (design/mockups/method.{lang}.html), in Stitch's arrangement: the title and lead in one
 * block, "Contents" over the list, each section under a rule (numbered by the stylesheet), chips as on item pages.
 */
function methodPage(lang) {
  const html = readFileSync(join(MOCKUPS, `method.${lang}.html`), 'utf8');
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  if (!main) throw new Error(`design/mockups/method.${lang}.html has no <main>`);
  const up = '../../';
  const text = main[1]
    .replaceAll(`href="home.${lang}.html"`, `href="${up}${lang}/"`)
    .replaceAll(`href="topic.${lang}.html"`, `href="${up}${lang}/topic/${DOMAINS[0]}/"`)
    .replaceAll(`href="method.${lang}.html"`, `href="${up}${lang}/method/"`)
    .replaceAll('corrections@example.org', CORRECTIONS_EMAIL)
    .replace(/<span class="verdict" data-v="([a-z_]+)">[^<]*<\/span>/g, (_, v) => chip(v, lang));
  const at = text.indexOf('<h2');
  const intro = (at < 0 ? text : text.slice(0, at))
    .replace(/<h1>[\s\S]*?<\/h1>\s*<p>[\s\S]*?<\/p>/, (head) => `<div class="m-head">${head}</div>`)
    .replace(/<nav [^>]*>/, (nav) => `${nav}\n    <h2 class="toc-h">${T[lang].contents}</h2>`);
  const sections = at < 0 ? '' : text.slice(at).split(/(?=<h2 )/).map((sec) => `  <section class="m-sec">\n  ${sec.trim()}\n  </section>`).join('\n');
  return shell({ lang, path: [lang, 'method'], title: `${T[lang].method} — KANVERIFY`, body: `<div class="page prose method">${intro}${sections}\n</div>` });
}

/** Language choice (L1, L2): the wordmark and the two links. No script, no redirect, no cookie. */
function rootPage() {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>KANVERIFY</title>
<link rel="stylesheet" href="assets/kanverify.css">
</head>
<body>
<main class="choose">
  <h1 class="brand">KANVERIFY</h1>
  <nav class="langs" aria-label="${T.fr.chooseLang} / ${T.en.chooseLang}">
    <a href="fr/" hreflang="fr" lang="fr">Français</a>
    <a href="en/" hreflang="en" lang="en">English</a>
  </nav>
</main>
</body>
</html>
`;
}


/**
 * For the tests only (design/site-v2.md §6 check 7): the model and the pages, so a test can set one entry's review
 * state to false before B1 adds it to the ledger. The build does not use this.
 */
export const forTests = Object.freeze({ model: (db, makersDir = MAKERS) => withMakers(model(db), makersDir), homePage, subjectPage, topicPage, claimPage, correctionsPage });

/**
 * index.json for one language (ia.md section 2), nothing else: no excerpt, URL, hash, jury,
 * criteria or history. The files differ only where a label depends on the language (the
 * Légifrance publisher). "<" is escaped so the file is inert if ever inlined.
 */
function indexJson(m, lang) {
  const subjects = {};
  for (const s of m.subjects.values()) subjects[s.id] = { id: s.id, name: s.name, kind: s.kind, country: s.country, slug: s.slug };
  const sources = {};
  for (const [id, o] of m.sources) {
    sources[id] = { title: o.title, kind: o.kind, publisher: publisherOf(o, lang), date: o.published_on, lang: o.lang };
  }
  const items = m.items.map((x) => ({
    id: x.id, s: x.s, type: x.type, domain: x.domain, said: x.said, deadline: x.deadline, basis: x.basis,
    verif: x.verif, verdict: x.verdict, confirmed: x.confirmed, lang: x.lang, q: x.q, fr: x.fr, en: x.en,
    role_fr: x.role_fr, role_en: x.role_en, sum_fr: x.sum_fr, sum_en: x.sum_en, oq_fr: x.oq_fr, oq_en: x.oq_en,
    src: x.src, ev: x.evidence.map((e) => ({ t: e.title, k: e.kind, p: publisherOf(e, lang), l: e.lang })),
  }));
  return JSON.stringify({ subjects, sources, items }).replace(/</g, String.fromCharCode(92) + 'u003c');
}

// ------------------------------------------------------------------ build

/** The rules versions of every snapshot the site shows. */
function rulesVersions(m) {
  const out = new Set();
  for (const c of m.claims.values()) for (const e of c.entries) if (e.snap?.verdict?.rules_version) out.add(e.snap.verdict.rules_version);
  return [...out].sort();
}

/** The jurors' maker marks (all of them, or the build stops) and the set of fallback warnings already printed. */
function withMakers(m, makersDir) {
  m.makers = loadMakers(makersDir);
  m.warned = new Set();
  return m;
}

/** Refuses to replace a folder the generator did not make. */
function checkOutDir(outDir) {
  if (!existsSync(outDir)) return;
  const entries = readdirSync(outDir);
  if (entries.length && !entries.includes(MARKER)) {
    throw new Error(`${outDir} is not empty and was not made by the site generator. Refusing to replace it.`);
  }
}

/**
 * Writes the French and English sites into outDir. Reads the ledger only.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} outDir
 * @param {{ today?: string, rename?: typeof renameSync, makersDir?: string }} [options] today: YYYY-MM-DD, passed to the home page,
 *   which no longer uses it (item pages read the build machine's date for "Passed"); rename: for tests that
 *   simulate a failed swap; makersDir: the jurors' maker marks and their notes (default src/site-assets/makers)
 * @returns {{ files: string[], items: number, claims: number, subjects: number }}
 */
export function buildSite(db, outDir, { today = localToday(), rename = renameSync, makersDir = MAKERS } = {}) {
  outDir = resolve(outDir);
  checkOutDir(outDir);
  const m = withMakers(model(db), makersDir);
  // Everything is written to a sibling folder first. The previous site is replaced only
  // once every page has rendered, and nothing from it survives (a page that should no
  // longer exist, such as a subject whose items were all withdrawn, is gone).
  const tag = randomUUID().slice(0, 8);
  const tmp = join(dirname(outDir), `.${basename(outDir)}.build-${tag}`);
  const old = join(dirname(outDir), `.${basename(outDir)}.old-${tag}`);
  mkdirSync(tmp, { recursive: true });
  const files = [];
  const write = (rel, content) => {
    const full = join(tmp, ...rel.split('/'));
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
    files.push(rel);
  };

  try {
    write(MARKER, 'Built by src/site.js. This folder is replaced on every build.' + String.fromCharCode(10));
    write('assets/kanverify.css', readFileSync(join(ASSETS, 'site.css')));
    write('assets/site.js', readFileSync(join(MOCKUPS, 'theme.js'), 'utf8') + String.fromCharCode(10) + readFileSync(join(ASSETS, 'views.js'), 'utf8'));
    write('index.html', rootPage());
      for (const lang of LANGS) {
      write(`${lang}/index.json`, indexJson(m, lang));
      write(`${lang}/index.html`, homePage(lang, m, today));
      for (const d of DOMAINS) write(`${lang}/topic/${d}/index.html`, topicPage(lang, m, d));
      for (const s of m.subjects.values()) {
        write(`${lang}/subject/${subjectDir(s)}/index.html`, subjectPage(lang, m, s));
        write(`${lang}/subject/${s.id}/index.html`, redirectPage(lang, s));
      }
      for (const c of m.claims.values()) write(`${lang}/claim/${c.id}/index.html`, claimPage(lang, m, c));
      write(`${lang}/method/index.html`, methodPage(lang));
      // Every version of the verdict rules a shown verdict was judged by (decision 0014).
      const versions = rulesVersions(m);
      for (const version of versions) write(`${lang}/method/rules-${version}/index.html`, rulesPage(lang, version, new Set(versions)));
      write(`${lang}/corrections/index.html`, correctionsPage(lang, m));
    }
  } catch (error) {
    rmSync(tmp, { recursive: true, force: true });
    throw error;
  }
  // Swap. If a rename fails (a file in the old site is open, for example), the previous
  // site is put back and the new build removed, so nothing is left beside the output.
  let movedOld = false;
  try {
    checkOutDir(outDir); // again, right before replacing it
    if (existsSync(outDir)) {
      rename(outDir, old);
      movedOld = true;
    }
    rename(tmp, outDir);
  } catch (error) {
    if (movedOld && !existsSync(outDir)) rename(old, outDir);
    rmSync(tmp, { recursive: true, force: true });
    throw new Error(`Could not replace ${outDir} with the new build (${error.code || error.message}). The previous site was kept.`, { cause: error });
  }
  rmSync(old, { recursive: true, force: true });
  files.shift(); // the marker is not part of the site
  return { files, items: m.items.length, claims: m.claims.size, subjects: m.subjects.size };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dbPath = resolve(here, '../data/kanverify.db');
  if (!existsSync(dbPath)) {
    console.error(`No database at ${dbPath}. Run "npm run db:init" first.`);
    process.exit(1);
  }
  const outDir = resolve(process.argv[2] || resolve(here, '../dist'));
  const db = openDatabase(dbPath);
  try {
    const r = buildSite(db, outDir);
    console.log(`Built ${r.files.length} files into ${outDir}: ${r.items} published items, ${r.claims} item pages, ${r.subjects} subjects.`);
  } finally {
    db.close();
  }
}
