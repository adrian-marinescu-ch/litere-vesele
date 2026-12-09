import { onlineConfig } from './online-config.js';
import { providerNames, linkedProviders, oauthOptions, identityErrorKey, oauthCallbackError } from './identity.js';

const names=providerNames;
const avatars={fox:'🦊',owl:'🦉',panda:'🐼',cat:'🐱',dragon:'🐉',rabbit:'🐰'};
let client, pendingClient, activeProfile=null, activeOwnerId=null, guestHandler=null;
export const onlineEnabled=Boolean(onlineConfig.url && onlineConfig.publishableKey);
export async function getClient(){
 if(!onlineEnabled) throw Error('NOT_CONFIGURED');
 if(!pendingClient) pendingClient=import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm').then(({createClient})=>{
  client=createClient(onlineConfig.url,onlineConfig.publishableKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  client.auth.onAuthStateChange((event,session)=>{if(activeProfile&&(event==='SIGNED_OUT'||session?.user.id!==activeOwnerId)){clearProfile();queueMicrotask(()=>guestHandler?.());}});
  return client;
 }).catch(e=>{pendingClient=null;throw e;});
 return pendingClient;
}
export async function rpc(name,args={}){
 const c=await getClient();const {data,error}=await c.rpc('lv_'+name,args);
 if(error) throw error;return data;
}
export function profile(){return activeProfile;}
export function clearProfile(){activeProfile=null;activeOwnerId=null;}
export function setupOnline({language,translate,onPlay,onGuest}){
 guestHandler=onGuest;
 const t=k=>translate('online.'+k);
 let dialog=document.getElementById('onlineDialog');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='onlineDialog';dialog.className='online-dialog';
  document.body.append(dialog);
 }
 const header=document.querySelector('.header-actions');
 let button=document.getElementById('onlineAccount');
 if(!button){button=document.createElement('button');button.id='onlineAccount';button.className='online-icon';header.append(button);}
 button.textContent='👤';button.title=t('account');button.setAttribute('aria-label',t('account'));
 let rank=document.getElementById('onlineRank');
 if(!rank){rank=document.createElement('button');rank.id='onlineRank';rank.className='online-icon';header.append(rank);}
 rank.textContent='🏆';rank.title=t('ranking');rank.setAttribute('aria-label',t('ranking'));
 const node=(tag,text,parent=dialog)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;parent.append(el);return el;};
 function action(text,fn,parent=dialog){
  const b=node('button',text,parent);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){status.textContent=t(['BANK_NOT_READY','DAILY_LIMIT','SESSION_EXPIRED','PROFILE_LIMIT','AUTH_REQUIRED'].includes(e.message)?e.message:'error');}finally{b.disabled=false;}};return b;
 }
 let status;
 function reset(title){
  dialog.replaceChildren();const top=node('div',null);top.className='online-top';
  node('h2',title,top);action('✕',()=>dialog.close(),top).setAttribute('aria-label',t('close'));
  status=node('p','');status.setAttribute('role','status');
  if(!dialog.open)dialog.showModal();
 }
 async function account(){
  reset(t('account'));
  action(t('guest'),async()=>{clearProfile();await onGuest();dialog.close();});
  if(!onlineEnabled){node('p',t('unconfigured'));return;}
  const c=await getClient();const {data,error}=await c.auth.getSession();if(error)throw error;
  if(!data.session){
   node('h3',t('parent'));node('p',t('intro'));
   const privacy=node('a',t('privacy'));privacy.href=new URL('../../privacy.html',import.meta.url);privacy.target='_blank';privacy.rel='noopener';
   for(const provider of onlineConfig.providers){
    action(t('login')+' '+names[provider],async()=>{
     const options=oauthOptions(new URL('../../',import.meta.url),language(),provider);
     const {error}=await c.auth.signInWithOAuth({provider,options});if(error)throw error;
    });
   }node('p',t('existingAccountHint'));return;
  }
  // Auth owns identity resolution. Never query, compare or merge users by email.
  const identities=node('section',null);identities.className='online-profile';
  node('h3',t('linkedAccounts'),identities);
  node('p',t('linkExplanation'),identities);
  try{
   const {data:identityData,error:identityError}=await c.auth.getUserIdentities();
   if(identityError)throw identityError;
   const linked=linkedProviders(identityData.identities);
   for(const provider of onlineConfig.providers){
    if(linked.has(provider)){node('p','✓ '+names[provider]+' — '+t('linked'),identities);continue;}
    action(t('linkProvider')+' '+names[provider],async()=>{
     if(!confirm(t('confirmLink')))return;
     try{
      const options=oauthOptions(new URL('../../',import.meta.url),language(),provider);
      const {error}=await c.auth.linkIdentity({provider,options});
      if(error)throw error;
     }catch(e){status.textContent=t(identityErrorKey(e));}
    },identities);
   }
  }catch(e){node('p',t(identityErrorKey(e)),identities);}
  if(await rpc('is_question_admin').catch(()=>false)){const link=node('a',language()==='ro'?'⚙ Administrare întrebări':'⚙ Question administration');link.href=new URL('../../admin/',import.meta.url);}
  node('h3',t('profiles'));const profiles=await rpc('profiles');
  if(!profiles.length)node('p',t('noProfiles'));
  for(const p of profiles){
   const card=node('section',null);card.className='online-profile';
   node('strong',avatars[p.avatar]+' '+p.nickname,card);
   action(t('play'),async()=>{activeProfile=p;activeOwnerId=data.session.user.id;await onPlay(p);dialog.close();},card);
   action(t('activity'),async()=>activity(p),card);
   const label=node('label',null,card);const check=node('input',null,label);check.type='checkbox';check.checked=p.visible;label.append(' '+t('visibility'));
   check.onchange=async()=>{check.disabled=true;try{await rpc('visibility',{p_profile:p.id,p_visible:check.checked});}catch{check.checked=!check.checked;status.textContent=t('error');}finally{check.disabled=false;}};
   action(t('export'),async()=>{const data=await rpc('export',{p_profile:p.id});const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='litere-vesele-profile.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},card);
   action(t('deleteProfile'),async()=>{if(!confirm(t('confirmDelete')))return;await rpc('delete_profile',{p_profile:p.id});if(activeProfile?.id===p.id){clearProfile();await onGuest();}await account();},card);
  }
  const select=node('select',null);select.setAttribute('aria-label',t('avatar'));
  for(const [key,value] of Object.entries(avatars)){const o=node('option',value+' '+key,select);o.value=key;}
  const privacy=node('a',t('privacy'));privacy.href=new URL('../../privacy.html',import.meta.url);privacy.target='_blank';privacy.rel='noopener';
  const label=node('label',null);const auth=node('input',null,label);auth.type='checkbox';label.append(' '+t('authorization'));
  const create=action(t('create'),async()=>{if(!auth.checked)return;await rpc('create_profile',{p_avatar:select.value,p_authorized:true});await account();});
  create.disabled=true;auth.onchange=()=>{create.disabled=!auth.checked;};
  action(t('ranking'),()=>leaderboard('weekly'));
  action(t('logout'),async()=>{const {error}=await c.auth.signOut({scope:'local'});if(error)throw error;if(activeProfile){clearProfile();await onGuest();}await account();});
  action(t('deleteAccount'),async()=>{if(!confirm(t('confirmDelete')))return;await rpc('delete_account');clearProfile();await onGuest();await c.auth.signOut({scope:'local'});await account();});
 }
 async function activity(p){
  reset(t('activity'));action(t('account'),account);node('p',t('activityInfo'));
  const a=await rpc('activity',{p_profile:p.id,p_language:language()});const progress=a.progress;
  for(const [key,value] of Object.entries({xp:progress.xp,attempts:progress.attempts,accuracy:progress.attempts?Math.round(progress.correct/progress.attempts*100)+'%':'0%',level:progress.level,rounds:progress.completedRounds}))node('p',t(key)+': '+value);
  node('h3',t('categories'));for(const c of a.categories)node('p',translate('categories.'+c.category)+': '+c.correct+'/'+c.attempts);
  node('h3',t('days'));for(const d of a.days)node('p',d.day+' · '+d.attempts+' · '+d.xp+' XP');
 }
 async function leaderboard(period){
  reset(t('ranking'));action(t('account'),account);
  if(!onlineEnabled){node('p',t('unconfigured'));return;}
  const c=await getClient();const {data}=await c.auth.getSession();if(!data.session){node('p',t('loginRequired'));return;}
  node('p',t('rankInfo'));const tabs=node('div',null);tabs.className='online-tabs';
  for(const value of ['weekly','monthly','all']){const b=action(t(value),()=>leaderboard(value),tabs);b.setAttribute('aria-pressed',String(value===period));}
  const rows=await rpc('leaderboard',{p_language:language(),p_period:period});
  if(!rows.length)node('p',t('noScores'));
  const list=node('ol',null);for(const row of rows)node('li',avatars[row.avatar]+' '+row.nickname+' — '+row.score+' XP',list);
 }
 function open(fn){fn().catch(()=>{if(status)status.textContent=t('error');});}
 button.onclick=()=>open(account);rank.onclick=()=>open(()=>leaderboard('weekly'));
 // Process OAuth callback even if the user has not reopened the account panel.
 const callbackUrl=new URL(location.href);
 const callbackError=oauthCallbackError(callbackUrl);
 if(onlineEnabled&&(callbackUrl.searchParams.has('code')||callbackError)){
  open(async()=>{
   await account();
   if(callbackError){
    status.textContent=t(identityErrorKey({code:callbackError}));
    const clean=new URL(location.href);
    for(const key of ['error','error_code','error_description'])clean.searchParams.delete(key);
    if(oauthCallbackError(new URL(location.origin+location.pathname+clean.hash)))clean.hash='';
    history.replaceState(null,'',clean);
   }
  });
 }
}
