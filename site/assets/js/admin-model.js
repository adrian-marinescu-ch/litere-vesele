// Pure editor helpers: validate the same portable schema as the database.
export const CATEGORY_ID=/^[a-z][a-z0-9_-]{0,63}$/;
const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,allowed)=>Object.keys(v).every(k=>allowed.includes(k));
export function emptyPack(locale){return {schemaVersion:1,locale,name:locale==='ro'?'Română':'English',questions:[]};}
export function validateEditorPack(pack,locale,categories){
 if(!object(pack)||!keys(pack,['schemaVersion','locale','name','questions'])||pack.schemaVersion!==1||pack.locale!==locale||!text(pack.name,100)||!Array.isArray(pack.questions)||pack.questions.length>1500||new TextEncoder().encode(JSON.stringify(pack)).length>2000000)throw Error('Invalid pack metadata, locale or size');
 const ids=new Set(),categoryIds=new Set(categories.map(c=>c.id));
 for(const q of pack.questions){
  const fail=msg=>{throw Error((q?.id||'Question')+': '+msg);};
  if(!object(q)||!ID.test(q.id||'')||ids.has(q.id))fail('Invalid or duplicate ID');
  ids.add(q.id);
  if(!keys(q,['id','type','difficulty','category','prompt','explanation','hint','answer','options','correct'])||!['spelling','single','multiple'].includes(q.type)||!Number.isInteger(q.difficulty)||q.difficulty<1||q.difficulty>5||!categoryIds.has(q.category)||!text(q.prompt,1000)||!text(q.explanation,2000)||('hint'in q&&!text(q.hint,1000)))fail('Invalid type, difficulty, category or text');
  if(q.type==='spelling'){
   if(!text(q.answer,100)||'options'in q||'correct'in q)fail('Invalid spelling answer');
  }else{
   if('answer'in q||!Array.isArray(q.options)||q.options.length<2||q.options.length>12)fail('Expected 2–12 options');
   const opts=new Set();
   for(const o of q.options){if(!object(o)||!keys(o,['id','text'])||!ID.test(o.id||'')||opts.has(o.id)||!text(o.text,1000))fail('Invalid or duplicate option');opts.add(o.id);}
   const correct=q.type==='single'?[q.correct]:q.correct;
   if(!Array.isArray(correct)||!correct.length||new Set(correct).size!==correct.length||correct.some(c=>typeof c!=='string'||!opts.has(c)))fail('Select valid correct answers');
  }
 }
 return pack;
}
export function importPack(current,incoming,mode,categories){
 validateEditorPack(incoming,current.locale,categories);
 const old=new Map(current.questions.map(q=>[q.id,q]));
 const incomingIds=new Set(incoming.questions.map(q=>q.id));
 const changes={added:0,updated:0,removed:0};
 for(const q of incoming.questions){if(!old.has(q.id))changes.added++;else if(JSON.stringify(old.get(q.id))!==JSON.stringify(q))changes.updated++;}
 if(mode==='replace')changes.removed=current.questions.filter(q=>!incomingIds.has(q.id)).length;
 const pack=mode==='replace'?structuredClone(incoming):{...current,questions:[...current.questions.filter(q=>!incomingIds.has(q.id)),...incoming.questions]};
 validateEditorPack(pack,current.locale,categories);return {pack,changes};
}
export function validateCategory(id,ro,en){
 if(!CATEGORY_ID.test(id)||!text(ro,100)||!text(en,100))throw Error('Use a lowercase stable ID and both category names');
 return {id,ro:ro.trim(),en:en.trim()};
}
