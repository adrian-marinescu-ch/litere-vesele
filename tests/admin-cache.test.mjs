import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {emptyPack,validateEditorPack,importPack,validateCategory} from '../site/assets/js/admin-model.js';
import {createPracticeLoader} from '../site/assets/js/practice-cache.js';
const categories=['hyphen','spelling','diacritics','grammar','punctuation','vocabulary'].map(id=>({id,ro:id,en:id}));
const pack=lang=>JSON.parse(readFileSync(new URL('../site/content/'+lang+'.json',import.meta.url),'utf8'));
test('repository packs are valid editor imports and round-trip unchanged',()=>{
 for(const lang of ['ro','en']){const p=pack(lang);assert.deepEqual(importPack(emptyPack(lang),p,'replace',categories).pack,p);}
});
test('merge updates by ID; replace counts removed questions',()=>{
 const p=pack('ro'),q=structuredClone(p.questions[0]);q.prompt+='!';
 const incoming={...p,questions:[q]};const merged=importPack(p,incoming,'merge',categories);
 assert.equal(merged.pack.questions.length,p.questions.length);assert.equal(merged.changes.updated,1);
 assert.equal(importPack(p,incoming,'replace',categories).changes.removed,p.questions.length-1);
});
test('invalid choices, duplicate IDs, wrong locale and unknown category fail',()=>{
 const p=pack('ro');assert.throws(()=>validateEditorPack(p,'en',categories));
 assert.throws(()=>validateEditorPack({...p,questions:[p.questions[0],p.questions[0]]},'ro',categories));
 assert.throws(()=>validateEditorPack({...p,questions:[{...p.questions[0],category:'unknown'}]},'ro',categories));
 assert.throws(()=>validateEditorPack({...p,questions:[{id:'q',type:'single',category:'grammar',difficulty:1,prompt:'P',explanation:'E',options:[{id:'a',text:'A'},{id:'b',text:'B'}],correct:'c'}]},'ro',categories));
});
test('category labels are editable with stable IDs',()=>{
 const c=validateCategory('verb-agreement',' Acord verbal ','Verb agreement');assert.equal(c.ro,'Acord verbal');
 const p=pack('ro');p.questions[0].category=c.id;assert.doesNotThrow(()=>validateEditorPack(p,'ro',[...categories,c]));assert.throws(()=>validateCategory('Bad ID','a','b'));
});
test('cache deduplicates requests, refreshes metadata only on same revision, downloads changed revision, preserves stale pack',async()=>{
 let time=0,revision=1,failed=false;const calls=[],data=new Map();
 const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const config={url:'https://example.test',publishableKey:'public'};
 const loader=createPracticeLoader({config,storage,now:()=>time,ttl:100,fetcher:async(url)=>{calls.push(String(url));if(failed)throw Error('offline');return {ok:true,json:async()=>String(url).includes('/rpc/')?{revision,categories:{grammar:'Grammar '+revision}}:pack('ro')};}});
 await Promise.all([loader('ro'),loader('ro')]);assert.equal(calls.length,2);
 await loader('ro');assert.equal(calls.length,2);
 time=101;await loader('ro');assert.equal(calls.length,3);
 revision=2;time=202;assert.equal((await loader('ro')).revision,2);assert.equal(calls.length,5);
 failed=true;time=303;assert.equal((await loader('ro')).revision,2);assert.equal(calls.length,6);
});
test('unconfigured backend loads bundled pack without database requests',async()=>{
 const calls=[];const loader=createPracticeLoader({config:{url:'',publishableKey:''},storage:null,fetcher:async url=>{calls.push(String(url));return {ok:true,json:async()=>pack('en')};}});
 assert.equal((await loader('en')).source,'bundled');assert.equal(calls.length,1);assert.match(calls[0],/content\/en.json$/);
});
