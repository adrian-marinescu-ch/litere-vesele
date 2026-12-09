import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onlineConfig } from '../site/assets/js/online-config.js';
import { onlineEnabled, getClient, profile, clearProfile } from '../site/assets/js/online.js';

test('five OAuth choices include Facebook and modern X OAuth',()=>{
 assert.deepEqual(onlineConfig.providers,['google','apple','azure','facebook','x']);
});
test('blank configuration preserves guest-only operation without loading remote SDK',async()=>{
 if(!onlineConfig.url || !onlineConfig.publishableKey){
  assert.equal(onlineEnabled,false);
  await assert.rejects(getClient(),/NOT_CONFIGURED/);
 }
 assert.equal(profile(),null);
 clearProfile();
});
test('online interface has matching Romanian and English keys',()=>{
 const packs=['ro','en'].map(lang=>JSON.parse(readFileSync(new URL('../site/i18n/'+lang+'.json',import.meta.url))));
 assert.deepEqual(Object.keys(packs[0].online).sort(),Object.keys(packs[1].online).sort());
});
test('public frontend contains no service role or OAuth client secret config fields',()=>{
 assert.deepEqual(Object.keys(onlineConfig).sort(),['providers','publishableKey','url']);
 assert.ok(!onlineConfig.publishableKey.startsWith('sb_secret_'));
});
test('privacy draft is available at the account dialog link',()=>{
 const text=readFileSync(new URL('../site/privacy.html',import.meta.url),'utf8');
 assert.match(text,/lang="ro"/);assert.match(text,/lang="en"/);
});
