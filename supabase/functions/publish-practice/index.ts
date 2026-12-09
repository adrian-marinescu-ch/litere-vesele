import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const headers = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const noSession={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function key(legacy:string,modern:string):string {
  const value=Deno.env.get(legacy);if(value)return value;
  const keys=JSON.parse(Deno.env.get(modern)||"{}");return keys.default||"";
}
function canonical(value:unknown):string {
  if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
  if(value!==null && typeof value==="object"){
    const obj=value as Record<string,unknown>;
    return "{"+Object.keys(obj).sort().map(k=>JSON.stringify(k)+":"+canonical(obj[k])).join(",")+"}";
  }return JSON.stringify(value);
}
Deno.serve(async (req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"METHOD_NOT_ALLOWED"},405);
 try{
  const auth=req.headers.get("Authorization");
  if(!auth?.startsWith("Bearer "))return reply({error:"AUTH_REQUIRED"},401);
  const url=Deno.env.get("SUPABASE_URL")||"";
  const callerKey=key("SUPABASE_ANON_KEY","SUPABASE_PUBLISHABLE_KEYS");
  const serverKey=key("SUPABASE_SERVICE_ROLE_KEY","SUPABASE_SECRET_KEYS");
  if(!url||!callerKey||!serverKey)return reply({error:"PUBLISHER_NOT_CONFIGURED"},503);
  const caller=createClient(url,callerKey,{...noSession,global:{headers:{Authorization:auth}}});
  const {data:identity,error:identityError}=await caller.auth.getUser(auth.slice(7));
  if(identityError||!identity.user)return reply({error:"AUTH_REQUIRED"},401);
  const {data:allowed,error:checkError}=await caller.rpc("lv_is_question_admin");
  if(checkError||allowed!==true)return reply({error:"ADMIN_REQUIRED"},403);
  const body=await req.json();
  if(!["ro","en"].includes(body?.language)||!Number.isSafeInteger(body.revision)||body.revision<1)return reply({error:"INVALID_REQUEST"},400);
  const args={p_language:body.language,p_expected_revision:body.revision};
  const {data:prepared,error:prepareError}=await caller.rpc("lv_admin_prepare_practice",args);
  if(prepareError)return reply({error:prepareError.message},409);
  // Never accept a question pack from the browser, and never query the ranked pool.
  const path=body.language+"/"+prepared.revision+".json";
  const content=JSON.stringify(prepared.pack);
  if(new TextEncoder().encode(content).length>2000000)return reply({error:"PACK_TOO_LARGE"},400);
  const storage=createClient(url,serverKey,noSession).storage.from("lv-practice-cache");
  const {error:uploadError}=await storage.upload(path,new Blob([content],{type:"application/json"}),{upsert:false,contentType:"application/json",cacheControl:"86400"});
  if(uploadError){
    // Retrying a completed upload is safe; never overwrite a release.
    const {data:existing,error:downloadError}=await storage.download(path);
    if(downloadError||!existing||canonical(JSON.parse(await existing.text()))!==canonical(prepared.pack))return reply({error:"RELEASE_UPLOAD_FAILED"},502);
  }
  const {data:result,error:finishError}=await caller.rpc("lv_admin_finish_practice",args);
  if(finishError)return reply({error:finishError.message},409);
  return reply(result);
 }catch{return reply({error:"PUBLISH_FAILED"},500);}
});
