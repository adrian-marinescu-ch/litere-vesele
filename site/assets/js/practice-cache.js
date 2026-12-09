import {onlineConfig} from './online-config.js';
import {validatePack} from './engine.js';
export const CACHE_TTL=15*60*1000;
const memory=new Map(), inflight=new Map();
export function validatePracticePack(pack,lang){
 if(pack?.schemaVersion!==1||pack.locale!==lang||typeof pack.name!=='string')throw Error('INVALID_PACK');
 validatePack(pack);return pack;
}
export async function loadPracticePack(lang,{fetcher=globalThis.fetch,storage=globalThis.localStorage,now=Date.now}={}){
 if(!['ro','en'].includes(lang))throw Error('INVALID_LANGUAGE');
 const key='lv-practice:v1:'+onlineConfig.url+':'+lang;
 let cached=memory.get(key);
 if(!cached)try{cached=JSON.parse(storage?.getItem(key)||'null');if(cached)validatePracticePack(cached.pack,lang);}catch{cached=null;}
 if(cached&&now()-cached.at<CACHE_TTL)return cached.pack;
 if(inflight.has(key))return inflight.get(key);
 const task=(async()=>{
  if(onlineConfig.url)try{
   const url=new URL('/storage/v1/object/public/lv-practice-cache/'+lang+'.json',onlineConfig.url);
   const response=await fetcher(url,{signal:AbortSignal.timeout(5000),credentials:'omit'});
   if(!response.ok)throw Error('CACHE_UNAVAILABLE');
   const pack=validatePracticePack(await response.json(),lang);
   const entry={at:now(),pack};memory.set(key,entry);try{storage?.setItem(key,JSON.stringify(entry));}catch{}return pack;
  }catch{if(cached)return cached.pack;}
  const response=await fetcher(new URL('../../content/'+lang+'.json',import.meta.url));
  if(!response.ok)throw Error('PACK_UNAVAILABLE');
  const pack=validatePracticePack(await response.json(),lang);
  // Retry the CDN after TTL, including after a fallback.
  memory.set(key,{at:now(),pack});return pack;
 })();
 inflight.set(key,task);try{return await task;}finally{inflight.delete(key);}
}
