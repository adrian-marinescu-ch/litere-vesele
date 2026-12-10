# Question pack contract (schemaVersion 1)

Read before modifying any practice bank. JSON UTF-8, NFC. Root object: schemaVersion (integer 1), locale (string matching filename), name (localized string), questions (nonempty array).

## Common fields

| Field | Type | Constraints |
|---|---|---|
| id | string | unique, stable, never reuse for a different question |
| type | string | single, multiple or spelling |
| difficulty | integer | 1–10 Romanian, 1–5 English; cover every level |
| category | string | grammar, spelling, hyphen, diacritics, punctuation, vocabulary |
| prompt | string | clear standalone instruction |
| explanation | string | explain the rule, not just the answer |
| hint | string (optional) | useful clue without giving away the solution |

## single

```json
{"id":"ro-example-1","type":"single","difficulty":3,"category":"grammar","prompt":"Completează: Noi ___ un model.","options":[{"id":"a","text":"creăm"},{"id":"b","text":"creeăm"}],"correct":"a","explanation":"La persoana I plural, forma este creăm."}
```

At least two options, each with a unique nonempty string id and text. correct is exactly one option ID (not index or label). UI shuffles options; never refer to their positions.

## multiple

```json
{"id":"ro-example-2","type":"multiple","difficulty":7,"category":"grammar","prompt":"Selectează toate enunțurile corecte.","options":[{"id":"a","text":"Noi creăm."},{"id":"b","text":"Tu scri."},{"id":"c","text":"Tu vii."}],"correct":["a","c"],"explanation":"Formele corecte sunt creăm, scrii și vii."}
```

correct is a nonempty array of unique option IDs. Exact set matching; order irrelevant. Prefer at least one distractor and two correct choices. No partial credit.

## spelling

```json
{"id":"ro-example-3","type":"spelling","difficulty":4,"category":"hyphen","prompt":"Completează: Maria ___ întors.","answer":"s-a","explanation":"Pronumele se leagă de auxiliar prin cratimă.","hint":"Este o formă verbală."}
```

answer is a nonempty string, maximum 100 characters (input limit). No options or correct. Comparison normalizes NFC, trims surrounding whitespace and ignores case; internal spacing, punctuation, hyphens and diacritics remain significant. Avoid ambiguous free-text prompts or multiple valid spellings.

## Difficulty and editorial criteria

1–2: frequent elementary forms; 3–4: inflection and orthography; 5–6: contextual grammar and lexical contrasts; 7–8: combined rules and multi-select; 9–10: several independent rules, advanced distinctions and plausible distractors. Difficulty is an editorial estimate, not empirically calibrated. Keep explanations concise and usable on phones. Do not equate unusual vocabulary with complexity. Check current DOOM norms, including accepted variants, and obtain educator review. Avoid positional clues, duplicates, and near-duplicate repetition where possible.

## Source and rights

Romanian practice bank: original contextual exercises and multi-rule combinations inspired by Carmen Ivanov, *613 greșeli gramaticale în limba română*, and its 50 thematic tests. IDs beginning ro-ci identify the originating exercise/topic references; numeric references are approximate and must be checked against the source before treating them as precise citations. See [the separate rights notice](../site/content/ro.LICENSE.md). Do not upload the book or reuse for model training. Public practice answers are not suitable for ranked/private banks.

Questions supplied directly by Carmen Ivanov (rather than adapted from her book) use stable `ro-ci-chat-NNN` IDs. Preserve the supplied answer key and choices, correcting only obvious presentation or wording errors; distinguish added explanations and difficulty estimates from the author’s supplied text. For multiple answers, make the selection instruction explicit. All direct contributions are covered by the same Romanian question-bank rights notice.

## Explanation display and scoring

`explanation` remains required, but is hidden by default in both question and feedback views. A player may explicitly reveal it at the cost of all XP for that question. Keep it separate from optional `hint` (unchanged) and the existing letter-tile assistance. This is a practice-only client-side penalty; ranked play requires server-side authorization and accounting.

## Verification

Run npm test. Check all unique IDs, option references, language/category coverage, all difficulty levels and exact-match behavior. Editorial review must also verify distractors, explanations, current norms, and semantic uniqueness. Any backend schema/RPC limits must be synchronized separately before importing levels above 5 into online play.
