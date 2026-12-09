import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { linkedProviders, oauthOptions, identityErrorKey, oauthCallbackError, isProvider } from '../site/assets/js/identity.js';
const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root));
const baseline=JSON.parse(read('contracts/database-baseline.json'));
const migrations=readdirSync(new URL('supabase/migrations/',root)).filter(f=>f.endsWith('.sql')).sort();
const blobSha=buffer=>createHash('sha1').update('blob '+buffer.length+'\0').update(buffer).digest('hex');
test('recorded database migrations are immutable, ordered and present',()=>{
 for(const [name,sha] of Object.entries(baseline.migrations)){
  assert.ok(migrations.includes(name),'Missing recorded migration '+name);
  assert.equal(blobSha(read('supabase/migrations/'+name)),sha,'Recorded migration changed: '+name);
 }
 assert.deepEqual(migrations.slice(0,Object.keys(baseline.migrations).length),Object.keys(baseline.migrations),'New migrations must be appended');
});
test('existing public RPC signatures and typed contract coverage stay compatible',()=>{
 const found=new Map();
 for(const path of migrations){
  const sql=read('supabase/migrations/'+path).toString();
  for(const [,name,args,result] of sql.matchAll(/create(?: or replace)? function public\.(lv_\w+)\(([^)]*)\) returns (\w+)/gi)){
   found.set(name,[args.trim().replace(/\s*,\s*/g,',').replace(/\s+/g,' '),result.toLowerCase()]);
  }
 }
 for(const [name,signature] of Object.entries(baseline.rpc))assert.deepEqual(found.get(name),signature,'Breaking RPC signature: '+name);
 const types=read('types/database-contracts.ts').toString();
 const typed=[...types.matchAll(/^\s*(lv_\w+): Call</gm)].map(m=>m[1]).sort();
 assert.deepEqual(typed,[...found.keys()].sort(),'Every public RPC needs a typed wire contract');
});
test('identity list is based on server providers, not email or provider subject',()=>{
 const values=linkedProviders([{provider:'google',identity_data:{email:'a@example.test'}},{provider:'facebook',identity_data:{email:'b@example.test'}},{provider:'google'},{provider:'unknown'}]);
 assert.deepEqual([...values],['google','facebook']);
 assert.throws(()=>linkedProviders([{email:'a@example.test'}]),/INVALID_IDENTITY/);
 assert.throws(()=>linkedProviders(null),/INVALID_IDENTITIES/);
 assert.equal(isProvider('constructor'),false);
});
test('OAuth linking preserves project subpath, locale and explicit provider selection',()=>{
 const base=new URL('https://example.test/litere-vesele/');
 assert.deepEqual(oauthOptions(base,'ro','facebook'),{redirectTo:'https://example.test/litere-vesele/?lang=ro'});
 assert.deepEqual(oauthOptions(base,'en','azure'),{redirectTo:'https://example.test/litere-vesele/?lang=en',scopes:'email'});
 assert.throws(()=>oauthOptions(base,'de','google'),/INVALID_LANGUAGE/);
 assert.throws(()=>oauthOptions(base,'ro','twitter'),/INVALID_PROVIDER/);
});
test('OAuth conflicts and disabled linking produce safe localized errors',()=>{
 assert.equal(identityErrorKey({code:'identity_already_exists'}),'identityConflict');
 assert.equal(identityErrorKey({code:'manual_linking_disabled'}),'linkDisabled');
 assert.equal(identityErrorKey('unknown'),'linkFailed');
 assert.equal(oauthCallbackError(new URL('https://example.test/?error_code=identity_already_exists')),'identity_already_exists');
 assert.equal(oauthCallbackError(new URL('https://example.test/#error_code=manual_linking_disabled')),'manual_linking_disabled');
 assert.equal(oauthCallbackError(new URL('https://example.test/?code=callback')),null);
});
