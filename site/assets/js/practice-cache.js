import {onlineConfig} from './online-config.js';
import {validatePack} from './engine.js';
export const CACHE_TTL=15*60*1000;
const validId=/^[a-z][a-z0-9_-]{0,63}$/;
export function validatePracticePack(pack,lang){
 if(pack?.schemaVersion!==1||pack.locale!==lang||typeof pack.name!=='string')throw Error('INVALID_PACK');
 validatePack(pack);return pack;
}
function labels(value){
 return Object.fromEntries(Object.entries(value||{}).filter(([id,name])=>validId.test(id)&&typeof name==='string'&&name.trim()&&name.length<=100));
}
function safeStorage(){try{return globalThis.localStorage;}catch{return undefined;}}
export function createPracticeLoader({config=onlineConfig,fetcher=(...args)=>fetch(...args),storage=safeStorage(),now=Date.now,ttl=CACHE_TTL}={}){
 const memory=new Map(),inflight=new Map();
 function read(key,lang){
  if(memory.has(key))return memory.get(key);
  try{const entry=JSON.parse(storage?.getItem(key)||'null');
   if(entry&&Number.isFinite(entry.at)){validatePracticePack(entry.pack,lang);return entry;}
  }catch{}return null;
 }
 function store(key,entry){memory.set(key,entry);try{storage?.setItem(key,JSON.stringify(entry));}catch{}return entry;}
 async function json(url,options={}){
  const response=await fetcher(url,{...options,signal:AbortSignal.timeout(5000),credentials:'omit'});
  if(!response.ok)throw Error('CACHE_UNAVAILABLE');return response.json();
 }
 async function load(lang){
  if(!['ro','en'].includes(lang))throw Error('INVALID_LANGUAGE');
  const key='lv-practice:v2:'+config.url+':'+lang;
  const cached=read(key,lang);
  if(cached&&now()-cached.at>=0&&now()-cached.at<ttl)return cached;
  if(inflight.has(key))return inflight.get(key);
  const task=(async()=>{
   let categories=cached?.categories||{};
   if(config.url&&config.publishableKey)try{
    // One small metadata request per language/TTL; the immutable pack is fetched
    // from Storage only when the revision changes. No auth or personalized data.
    const manifest=await json(new URL('/rest/v1/rpc/lv_practice_manifest',config.url),{
     method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_language:lang})
    });
    categories=labels(manifest.categories);
    const revision=manifest.revision;
    if(revision!==null&&(!Number.isSafeInteger(revision)||revision<1))throw Error('INVALID_REVISION');
    if(cached&&cached.revision===revision&&cached.source==='cdn'){
     return store(key,{...cached,at:now(),categories});
    }
    if(revision!==null){
     const pack=validatePracticePack(await json(new URL('/storage/v1/object/public/lv-practice-cache/'+lang+'/'+revision+'.json',config.url)),lang);
     return store(key,{pack,categories,revision,source:'cdn',at:now()});
    }
   }catch{
    if(cached)return store(key,{...cached,categories,at:now()});
   }
   if(cached&&cached.source==='bundled')return store(key,{...cached,categories,at:now()});
   try{
    const pack=validatePracticePack(await json(new URL('../../content/'+lang+'.json',import.meta.url)),lang);
    return store(key,{pack,categories,revision:null,source:'bundled',at:now()});
   }catch(e){if(cached)return store(key,{...cached,categories,at:now()});throw e;}
  })();
  inflight.set(key,task);try{return await task;}finally{inflight.delete(key);}
 }
 return load;
}
export const loadPracticeContent=createPracticeLoader();
export async function loadPracticePack(lang){return (await loadPracticeContent(lang)).pack;}
