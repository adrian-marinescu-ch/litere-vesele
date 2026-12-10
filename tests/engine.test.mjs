import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyResult, awardRoundBadge, maxLevelForPack, freshProgress, getPoints, isCorrect, normalizeAnswer, selectQuestion, shuffledTiles, validatePack } from '../site/assets/js/engine.js';

const read = (lang) => JSON.parse(readFileSync(new URL(`../site/content/${lang}.json`, import.meta.url), 'utf8'));

for (const lang of ['ro', 'en']) {
  const pack = read(lang);
  test(`${lang}: valid and sufficiently varied question bank`, () => {
    assert.equal(validatePack(pack), true);
    assert.ok(pack.questions.length >= 25);
    assert.deepEqual([...new Set(pack.questions.map((q) => q.difficulty))].sort((a,b)=>a-b), lang === 'ro' ? [1,2,3,4,5,6,7,8,9,10] : [1,2,3,4,5]);
    if (lang === 'ro') assert.equal(pack.questions.length, 1011);
    for (const type of ['single','multiple','spelling']) assert.ok(pack.questions.some((q) => q.type === type));
  });
  test(`${lang}: each spelling answer is unambiguous in exact-match checker`, () => {
    for (const q of pack.questions.filter((q) => q.type === 'spelling')) {
      assert.equal(isCorrect(q, q.answer), true, q.id);
      assert.equal(isCorrect(q, `  ${q.answer}  `), true, q.id);
      if (q.answer.includes('-')) assert.equal(isCorrect(q, q.answer.replace('-', '')), false, `${q.id}: hyphen required`);
    }
  });
  test(`${lang}: correct choice identifiers exist`, () => {
    for (const q of pack.questions.filter((q) => q.type !== 'spelling')) {
      const answer = q.type === 'single' ? q.correct : q.correct;
      assert.equal(isCorrect(q, answer), true, q.id);
    }
  });
}

test('Romanian diacritics are not silently discarded', () => {
  assert.notEqual(normalizeAnswer('Ți-a'), normalizeAnswer('Ti-a'));
  assert.equal(normalizeAnswer('  ȚI-A '), 'ți-a');
  assert.notEqual(normalizeAnswer('s - a'), normalizeAnswer('s-a'));
});

test('multiple-select validates exact sets, not just overlap', () => {
  const q = { type: 'multiple', correct: ['1','3'] };
  assert.equal(isCorrect(q,['1','3']), true);
  assert.equal(isCorrect(q,['1','3','2']), false);
  assert.equal(isCorrect(q,['1']), false);
  assert.equal(isCorrect(q,['1','1']), false);
});

test('adaptive level rises after correct streak and falls after 2 mistakes', () => {
  let p = freshProgress();
  for (let n=0;n<3;n++) p = applyResult(p,{ correct:true, points:20 });
  assert.equal(p.level,2);
  assert.equal(p.xp,60);
  p=applyResult(p,{correct:false});
  assert.equal(p.level,2);
  p=applyResult(p,{correct:false});
  assert.equal(p.level,1);
  assert.equal(p.streak,0);
  assert.equal(p.correct,3);
});

test('levels stay within bounds', () => {
  let p = freshProgress();
  for(let i=0;i<30;i++) p=applyResult(p,{correct:true,points:10});
  assert.equal(p.level,10);
  for(let i=0;i<30;i++) p=applyResult(p,{correct:false});
  assert.equal(p.level,1);
});

test('streak bonus and tile hint scoring', () => {
  const q = { difficulty: 4 };
  assert.equal(getPoints(q,0,false),30);
  assert.equal(getPoints(q,0,true),24);
  assert.ok(getPoints(q,3,false)>getPoints(q,0,false));
});

test('question selection avoids repeats when unseen options exist', () => {
  const bank=[{id:'a',difficulty:1},{id:'b',difficulty:1},{id:'c',difficulty:5}];
  assert.equal(selectQuestion(bank,1,['a'],'a',()=>0).id,'b');
});

test('letter tiles keep all original characters including hyphens', () => {
  const tiles=shuffledTiles('într-o',()=>0.5);
  assert.equal(tiles.length,6);
  assert.deepEqual(tiles.map(t=>t.letter).sort(),Array.from('într-o').sort());
});

test('full perfect round earns badge', () => {
  const p=awardRoundBadge(freshProgress(),{count:10,correct:10});
  assert.ok(p.badges.includes('perfect'));
  assert.equal(p.completedRounds,1);
});

test('English cap and legacy progress',()=>{let p=freshProgress();delete p.difficultyCorrect;for(let i=0;i<30;i++)p=applyResult(p,{correct:true,difficulty:5,maxLevel:maxLevelForPack(read('en'))});assert.equal(p.level,5);assert.equal(p.difficultyCorrect[5],30);assert.ok(!p.badges.includes('expert'));});
test('advanced badges count actual question difficulty',()=>{let p=freshProgress();for(let i=0;i<30;i++)p=applyResult(p,{correct:true,difficulty:1});assert.ok(!p.badges.includes('elite'));for(let i=0;i<25;i++)p=applyResult(p,{correct:true,difficulty:10});assert.ok(p.badges.includes('elite'));assert.ok(p.badges.includes('precision'));});

test('Romanian questions supplied directly by Carmen Ivanov retain the answer key', () => {
  const questions = read('ro').questions.filter(q => q.id.startsWith('ro-ci-chat-'));
  assert.equal(questions.length, 11);
  const expected = ['c','b','c','a','b','a','b','c','c','c',['b','d']];
  for (const [i, q] of questions.entries()) {
    assert.equal(q.id, 'ro-ci-chat-' + String(i + 1).padStart(3, '0'));
    assert.deepEqual(q.correct, expected[i]);
    assert.equal(isCorrect(q, expected[i]), true);
  }
  const last = questions[10];
  assert.equal(last.type, 'multiple');
  assert.equal(isCorrect(last, ['d','b']), true);
  assert.equal(isCorrect(last, ['b']), false);
  assert.equal(isCorrect(last, ['d']), false);
  assert.equal(isCorrect(last, ['b','c','d']), false);
});
