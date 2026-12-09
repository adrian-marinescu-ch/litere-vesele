import {getClient,rpc,onlineEnabled} from './online.js';
import {onlineConfig} from './online-config.js';
import {emptyPack,validateEditorPack,importPack,validateCategory} from './admin-model.js';
import {correctAnswerText} from './engine.js';
const $=id=>document.getElementById(id);
const state={client:null,locale:'ro',pool:'practice',pack:null,revision:0,published:null,categories:[],dirty:false,busy:false,editing:null,editingCategory:null,options:[]};
const providers={google:'Google',apple:'Apple',azure:'Microsoft',facebook:'Facebook',x:'X'};
function node(tag,text,parent){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n;}
function button(text,fn,parent){const b=node('button',text,parent);b.type='button';b.addEventListener('click',fn);return b;}
function status(text,error=false){$('status').textContent=text;$('status').dataset.error=String(error);}
function errorText(e){return e?.message||String(e);}
function categoryName(id){const c=state.categories.find(c=>c.id===id);return c?.[state.locale]||id;}
function args(){return {p_language:state.locale,p_pool:state.pool};}
function updateButtons(){
 const ready=!!state.pack&&!state.busy;
 for(const id of ['addQuestion','importButton','importMode','exportButton','saveDraft','publish','seedButton','reload','locale','pool','addCategory','exportCategories','questionsTab','categoriesTab'])$(id).disabled=state.busy;
 $('addQuestion').disabled=!ready||!state.categories.length;$('importButton').disabled=!ready;$('exportButton').disabled=!ready;
 $('saveDraft').disabled=!ready||!state.dirty;
 $('publish').disabled=!ready||state.dirty||state.revision<1||state.pack.questions.length<(state.pool==='ranked'?10:1);
 $('seedButton').hidden=state.pool!=='practice';$('seedButton').disabled=!ready;
 document.body.dataset.busy=String(state.busy);
}
async function run(fn){if(state.busy)return;state.busy=true;updateButtons();try{await fn();}catch(e){status(errorText(e),true);}finally{state.busy=false;updateButtons();}}
function allowDiscard(){return !state.dirty||confirm('Discard unsaved changes?');}
function selectCategories(select,all=false,selected=''){
 select.replaceChildren();if(all){const o=node('option','All categories',select);o.value='';}
 for(const c of state.categories){const o=node('option',c[state.locale]+' ('+c.id+')',select);o.value=c.id;}
 select.value=selected;if(!all&&!select.value&&state.categories.length)select.value=state.categories[0].id;
}
function render(){
 $('bankState').textContent='Draft revision: '+state.revision+' · Published: '+(state.published??'not published')+(state.dirty?' · Unsaved changes':'');
 $('poolNotice').textContent=state.pool==='ranked'?'PRIVATE: never publish or reuse public practice questions here. Exports contain secret answers.':'PUBLIC: published questions and answers are downloadable by anyone and cached.';
 selectCategories($('filterCategory'),true,$('filterCategory').value);
 const query=$('search').value.toLowerCase(),cat=$('filterCategory').value,level=$('filterDifficulty').value;
 const list=(state.pack?.questions||[]).filter(q=>(!cat||q.category===cat)&&(!level||q.difficulty===Number(level))&&(!query||[q.id,q.prompt,categoryName(q.category),q.type].join(' ').toLowerCase().includes(query)));
 $('count').textContent=list.length+' / '+(state.pack?.questions.length||0)+' questions';
 $('questionList').replaceChildren();
 for(const q of list){
  const row=node('article',null,$('questionList'));row.className='question-row';
  const copy=node('div',null,row);copy.className='row-copy';node('strong',q.prompt,copy);node('p',q.id+' · '+q.type+' · '+categoryName(q.category)+' · Level '+q.difficulty,copy);
  const actions=node('div',null,row);actions.className='row-actions';
  button('Edit',()=>openQuestion(q),actions).disabled=state.busy;
  button('Duplicate',()=>openQuestion({...structuredClone(q),id:nextId()},true),actions).disabled=state.busy;
  button('Delete',()=>{if(state.busy||!confirm('Delete '+q.id+' from draft?'))return;state.pack.questions=state.pack.questions.filter(x=>x.id!==q.id);state.dirty=true;render();},actions).disabled=state.busy;
 }
 $('categoryList').replaceChildren();
 for(const c of state.categories){
  const row=node('article',null,$('categoryList'));row.className='category-row';const copy=node('div',null,row);copy.className='row-copy';
  node('strong',c.ro+' / '+c.en,copy);node('p',c.id+' · Revision '+c.revision,copy);
  button('Edit names',()=>openCategory(c),row).disabled=state.busy;
 }
 updateButtons();
}
async function loadBank(locale=state.locale,pool=state.pool){
 const data=await rpc('admin_read_pack',{p_language:locale,p_pool:pool});
 state.locale=locale;state.pool=pool;state.pack=data.pack||emptyPack(locale);state.revision=data.revision;state.published=data.publishedRevision;state.dirty=false;
 $('locale').value=locale;$('pool').value=pool;$('search').value='';$('filterCategory').value='';$('filterDifficulty').value='';render();status('Draft loaded.');
}
async function loadCategories(){state.categories=await rpc('admin_categories');}
function nextId(){return state.locale+'-'+crypto.randomUUID().slice(0,12);}
function openQuestion(q=null,duplicate=false){
 if(state.busy)return;state.editing=q&&!duplicate?q.id:null;
 $('questionId').value=q?.id||nextId();$('questionId').readOnly=state.editing!==null;
 $('type').value=q?.type||'spelling';selectCategories($('category'),false,q?.category||'');
 $('difficulty').value=String(q?.difficulty||1);$('prompt').value=q?.prompt||'';$('answer').value=q?.answer||'';$('hint').value=q?.hint||'';$('explanation').value=q?.explanation||'';
 const correct=q?.type==='single'?[q.correct]:q?.correct||[];
 state.options=q?.options?.map(o=>({...o,correct:correct.includes(o.id)}))||[{id:'a',text:'',correct:true},{id:'b',text:'',correct:false}];
 $('editorError').textContent='';$('previewArea').hidden=true;renderOptions();$('questionDialog').showModal();
}
function renderOptions(){
 const type=$('type').value;$('answerLabel').hidden=type!=='spelling';$('answer').required=type==='spelling';$('choices').hidden=type==='spelling';
 $('optionList').replaceChildren();
 if(type==='single'){let first=true;for(const o of state.options){if(o.correct){o.correct=first;first=false;}}}
 for(const [i,o] of state.options.entries()){
  const row=node('div',null,$('optionList'));row.className='option-row';const mark=node('input',null,row);mark.type=type==='single'?'radio':'checkbox';mark.name='correctOption';mark.checked=o.correct;mark.setAttribute('aria-label','Correct option '+(i+1));
  mark.onchange=()=>{if(type==='single')state.options.forEach(x=>x.correct=false);o.correct=mark.checked;};
  const input=node('input',null,row);input.value=o.text;input.maxLength=1000;input.setAttribute('aria-label','Option '+(i+1));input.oninput=()=>o.text=input.value;
  button('Remove',()=>{state.options.splice(i,1);renderOptions();},row).disabled=state.options.length<=2;
 }$('addOption').disabled=state.options.length>=12;
}
function questionFromForm(){
 const type=$('type').value;const q={id:$('questionId').value.trim(),type,difficulty:Number($('difficulty').value),category:$('category').value,prompt:$('prompt').value.trim(),explanation:$('explanation').value.trim()};
 if($('hint').value.trim())q.hint=$('hint').value.trim();
 if(type==='spelling')q.answer=$('answer').value.trim();
 else {q.options=state.options.map(({id,text})=>({id,text:text.trim()}));const correct=state.options.filter(o=>o.correct).map(o=>o.id);q.correct=type==='single'?correct[0]:correct;}
 const questions=state.pack.questions.filter(x=>x.id!==state.editing);
 const pack={...state.pack,questions:[...questions,q]};validateEditorPack(pack,state.locale,state.categories);return q;
}
function download(data,name){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));const a=node('a',null,document.body);a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function openCategory(c=null){if(state.busy)return;state.editingCategory=c;$('categoryId').value=c?.id||'';$('categoryId').readOnly=!!c;$('nameRo').value=c?.ro||'';$('nameEn').value=c?.en||'';$('categoryError').textContent='';$('categoryDialog').showModal();}
$('categoryForm').onsubmit=async e=>{e.preventDefault();if(state.busy)return;const submit=e.submitter;submit.disabled=true;
 try{const c=validateCategory($('categoryId').value.trim(),$('nameRo').value,$('nameEn').value);await rpc('admin_save_category',{p_id:c.id,p_ro:c.ro,p_en:c.en,p_expected_revision:state.editingCategory?.revision??0});await loadCategories();$('categoryDialog').close();render();status('Category saved. Public labels refresh on the next cache check.');}catch(e){$('categoryError').textContent=errorText(e);}finally{submit.disabled=false;}};
$('cancelCategory').onclick=()=>$('categoryDialog').close();
$('addCategory').onclick=()=>openCategory();$('exportCategories').onclick=()=>download({schemaVersion:1,categories:state.categories.map(({id,ro,en})=>({id,ro,en}))},'categories.json');
$('questionForm').onsubmit=e=>{e.preventDefault();try{const q=questionFromForm(),i=state.pack.questions.findIndex(x=>x.id===state.editing);if(i<0)state.pack.questions.push(q);else state.pack.questions[i]=q;state.dirty=true;$('questionDialog').close();render();}catch(e){$('editorError').textContent=errorText(e);}};
$('type').onchange=renderOptions;$('addOption').onclick=()=>{state.options.push({id:'o-'+crypto.randomUUID().slice(0,8),text:'',correct:false});renderOptions();};
$('cancelQuestion').onclick=()=>$('questionDialog').close();
$('preview').onclick=()=>{try{const q=questionFromForm();$('previewArea').textContent=[q.prompt,...(q.options||[]).map(o=>'○ '+o.text),'Correct: '+correctAnswerText(q),q.hint?'Hint: '+q.hint:'',q.explanation].filter(Boolean).join('\n');$('previewArea').hidden=false;$('editorError').textContent='';}catch(e){$('editorError').textContent=errorText(e);}};
$('addQuestion').onclick=()=>openQuestion();
for(const id of ['search','filterCategory','filterDifficulty'])$(id).addEventListener(id==='search'?'input':'change',render);
$('reload').onclick=()=>{if(allowDiscard())run(async()=>{await loadCategories();await loadBank();});};
for(const id of ['locale','pool'])$(id).onchange=()=>{const locale=$('locale').value,pool=$('pool').value;if(!allowDiscard()){$('locale').value=state.locale;$('pool').value=state.pool;return;}run(async()=>{try{await loadBank(locale,pool);}finally{$('locale').value=state.locale;$('pool').value=state.pool;}});};
$('exportButton').onclick=()=>{if(state.pool==='ranked'&&!confirm('This export contains private ranked answers. Keep it out of public repositories and caches. Continue?'))return;download(state.pack,state.locale+'.json');};
function applyImport(incoming){const mode=$('importMode').value;const result=importPack(state.pack,incoming,mode,state.categories);if(!confirm(mode+': '+result.changes.added+' added, '+result.changes.updated+' updated, '+result.changes.removed+' removed. Apply to draft?'))return;state.pack=result.pack;state.dirty=true;render();status('Import staged. Save draft to persist it.');}
$('importButton').onclick=()=>$('importFile').click();
$('importFile').onchange=()=>{const file=$('importFile').files[0];$('importFile').value='';if(file)run(async()=>{if(file.size>2000000)throw Error('Import exceeds 2 MB');applyImport(JSON.parse(await file.text()));});};
$('seedButton').onclick=()=>run(async()=>{if(state.pool!=='practice')throw Error('Bundled questions are public practice only');const res=await fetch(new URL('../../content/'+state.locale+'.json',import.meta.url));if(!res.ok)throw Error('Could not load bundled pack');applyImport(await res.json());});
$('saveDraft').onclick=()=>run(async()=>{validateEditorPack(state.pack,state.locale,state.categories);const d=await rpc('admin_save_pack',{...args(),p_pack:state.pack,p_expected_revision:state.revision});state.revision=d.revision;state.published=d.publishedRevision;state.dirty=false;render();status('Draft saved. Players are not affected until publication.');});
$('publish').onclick=()=>{if(state.dirty||!confirm('Publish saved '+state.pool+' revision '+state.revision+'?'))return;run(async()=>{let result;if(state.pool==='ranked'){result=await rpc('admin_publish_ranked',{p_language:state.locale,p_expected_revision:state.revision});}else{const {data,error}=await state.client.functions.invoke('publish-practice',{body:{language:state.locale,revision:state.revision}});if(error){let message=error.message;try{message=(await error.context.json()).error||message;}catch{}throw Error(message);}result=data;}if(!result||result.revision!==state.revision)throw Error('Publication not confirmed');state.published=result.revision;render();status('Published revision '+result.revision+' ('+result.count+' questions).');});};
function showTab(categories){$('categories').hidden=!categories;$('questions').hidden=categories;$('categoriesTab').setAttribute('aria-pressed',String(categories));$('questionsTab').setAttribute('aria-pressed',String(!categories));}
$('categoriesTab').onclick=()=>showTab(true);$('questionsTab').onclick=()=>showTab(false);
window.addEventListener('beforeunload',e=>{if(state.dirty){e.preventDefault();e.returnValue='';}});
async function boot(){
 $('workspace').hidden=true;$('gate').hidden=false;$('gate').replaceChildren();$('authActions').replaceChildren();
 if(!onlineEnabled){node('p','Supabase is not configured. Configure the public project URL and publishable key first.',$('gate'));return;}
 state.client=await getClient();const {data,error}=await state.client.auth.getSession();if(error)throw error;
 if(!data.session){node('p','Sign in with an authorized administrator account.',$('gate'));for(const provider of onlineConfig.providers)button('Continue with '+providers[provider],()=>run(async()=>{const redirect=new URL('../../admin/',import.meta.url);const {error}=await state.client.auth.signInWithOAuth({provider,options:{redirectTo:redirect.href,...(provider==='azure'?{scopes:'email'}:{})}});if(error)throw error;}),$('gate'));return;}
 button('Sign out',()=>{if(allowDiscard())run(async()=>{const {error}=await state.client.auth.signOut();if(error)throw error;state.pack=null;state.categories=[];state.dirty=false;$('questionList').replaceChildren();$('categoryList').replaceChildren();await boot();});},$('authActions'));
 if(await rpc('is_question_admin')!==true){node('p','Access denied. This account is not an authorized question administrator.',$('gate'));return;}
 await loadCategories();await loadBank();$('gate').hidden=true;$('workspace').hidden=false;
}
run(boot);
