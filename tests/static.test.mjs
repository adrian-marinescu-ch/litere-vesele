import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../site/', import.meta.url);
const json = (file) => JSON.parse(readFileSync(new URL(file, root), 'utf8'));
const ro = json('i18n/ro.json');
const en = json('i18n/en.json');
const content = (lang) => json(`content/${lang}.json`);
function keys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k,v]) => typeof v === 'string' ? [prefix+k] : keys(v,prefix+k+'.'));
}

test('Romanian and English interface packs have identical translation key coverage', () => {
  assert.deepEqual(keys(ro).sort(), keys(en).sort());
});

test('all question categories are translated in both languages', () => {
  for(const lang of ['ro','en']) {
    for(const q of content(lang).questions) assert.equal(typeof json(`i18n/${lang}.json`).categories[q.category],'string', `${lang} ${q.id}`);
  }
});

test('question and UI locale metadata agrees and has expected version', () => {
  for(const lang of ['ro','en']) {
    const pack=content(lang);
    assert.equal(pack.locale,lang);
    assert.equal(pack.schemaVersion,1);
  }
});

test('static HTML declares all IDs used for initial controls', () => {
  const html=readFileSync(new URL('index.html',root),'utf8');
  for(const id of ['quizPanel','languageSelect','xpValue','levelValue','badges','levelTrack','resetButton','screenReaderStatus']) {
    assert.ok(html.includes(`id="${id}"`),`missing ${id}`);
  }
});

test('browser assets contain no mandatory third party runtime scripts', () => {
  const html=readFileSync(new URL('index.html',root),'utf8');
  assert.ok(html.includes('type="module" src="./assets/js/main.js"'));
  assert.ok(html.includes('href="./assets/styles.css"'));
  assert.ok(!html.includes('https://'), 'No external asset references');
});

test('quiz audio is deferred until dedicated voice-over is available', () => {
  const js=readFileSync(new URL('assets/js/main.js',root),'utf8');
  const css=readFileSync(new URL('assets/styles.css',root),'utf8');
  const html=readFileSync(new URL('index.html',root),'utf8');
  assert.doesNotMatch(js+html, /speechSynthesis|SpeechSynthesisUtterance|speakQuestion|speakExplanation|listen-button|readAloudPrompt/);
  assert.doesNotMatch(css, /listen-button|read-aloud-tip/);
  for(const ui of [ro,en]) for(const key of ['listenQuestion','listenExplanation','readAloudPrompt']) assert.ok(!Object.hasOwn(ui,key));
  assert.match(js, /screenReaderStatus/);
  assert.match(js, /aria-live="polite"/);
});

test('explanation is opt-in before and after grading with translated cost messaging', () => {
  const js=readFileSync(new URL('assets/js/main.js',root),'utf8');
  assert.match(js, /state\.explanation = \{ revealed: false, awardedXP: 0 \}/);
  assert.match(js, /getPoints\(q, state\.progress\.streak, assisted, state\.explanation\.revealed\)/);
  assert.match(js, /querySelector\('\.feedback'\)\.append\(\$\('explanationControl'\)\)/);
  assert.match(js, /if \(state\.explanation\.revealed\) \{\s*mount\.innerHTML/);
  assert.doesNotMatch(js.slice(js.indexOf('function submitAnswer'),js.indexOf('function showSummary')), /q\.explanation/);
  for (const ui of [ro,en]) for (const key of ['showExplanationCost','showExplanation','explanationBeforeWarning','explanationAfterWarning','explanationNoXP']) assert.equal(typeof ui[key],'string');
  for (const ui of [ro,en]) assert.equal(typeof ui.badges.explanationExplorer,'string');
});

test('mobile layout keeps the question scroller separate from persistent actions', () => {
  const js=readFileSync(new URL('assets/js/main.js',root),'utf8');
  const css=readFileSync(new URL('assets/styles.css',root),'utf8');
  assert.match(css, /\.content-grid\{\s*display:grid;grid-template-columns:minmax\(0,1fr\);grid-template-rows:minmax\(0,1fr\);\s*align-items:stretch/);
  assert.match(css, /\.quiz-panel:has\(>\.game-question-body\)\{grid-template-rows:auto auto minmax\(0,1fr\) auto\}/);
  assert.match(css, /\.game-question-body,\.summary,\.sidebar,\.loading,\.error-message\{\s*min-height:0;min-width:0;overflow-y:auto/);
  assert.match(css, /\.game-nav\{\s*position:static;display:flex/);
  assert.doesNotMatch(css, /\.game-nav\{position:fixed/);
  assert.match(js, /id="feedbackMount" aria-live="polite"><\/div><\/div>\s*<div class="quiz-actions">/);
  assert.match(js, /<\/div><div class="quiz-actions"><button class="primary-button" id="newRound"/);
  assert.match(js, /visualViewport\?\.addEventListener\('scroll', syncGameViewport\)/);
  assert.match(js, /enterkeyhint="send"/);
});
