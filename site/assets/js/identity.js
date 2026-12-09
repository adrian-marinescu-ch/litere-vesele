// @ts-check
/** @typedef {import('../../../types/database-contracts.js').AuthProvider} AuthProvider */
/** @typedef {import('../../../types/database-contracts.js').Locale} Locale */
/** @type {Readonly<Record<AuthProvider,string>>} */
export const providerNames=Object.freeze({google:'Google',apple:'Apple',azure:'Microsoft',facebook:'Facebook',x:'X'});

/** @param {unknown} value @returns {value is AuthProvider} */
export function isProvider(value){
 return typeof value==='string'&&Object.hasOwn(providerNames,value);
}

/** Only server-returned identities are considered. No email matching.
 * @param {unknown} value @returns {ReadonlySet<AuthProvider>}
 */
export function linkedProviders(value){
 if(!Array.isArray(value))throw new Error('INVALID_IDENTITIES');
 /** @type {Set<AuthProvider>} */
 const result=new Set();
 for(const entry of value){
  /** @type {unknown} */
  const item=entry;
  if(typeof item!=='object'||item===null||!('provider' in item)||typeof item.provider!=='string')throw new Error('INVALID_IDENTITY');
  if(isProvider(item.provider))result.add(item.provider);
 }
 return result;
}

/** @param {URL} base @param {Locale} language @param {AuthProvider} provider
 * @returns {{redirectTo:string,scopes?:string}}
 */
export function oauthOptions(base,language,provider){
 if(language!=='ro'&&language!=='en')throw new Error('INVALID_LANGUAGE');
 if(!isProvider(provider))throw new Error('INVALID_PROVIDER');
 const redirect=new URL(base.href);
 redirect.searchParams.set('lang',language);
 return provider==='azure'?{redirectTo:redirect.href,scopes:'email'}:{redirectTo:redirect.href};
}

/** @param {unknown} error @returns {'identityConflict'|'linkDisabled'|'linkFailed'} */
export function identityErrorKey(error){
 const code=typeof error==='object'&&error!==null&&'code' in error?error.code:null;
 if(code==='identity_already_exists'||code==='email_conflict_identity_not_deletable'||code==='email_exists')return 'identityConflict';
 if(code==='manual_linking_disabled')return 'linkDisabled';
 return 'linkFailed';
}

/** @param {URL} url @returns {string|null} */
export function oauthCallbackError(url){
 const fragment=new URLSearchParams(url.hash.slice(1));
 return url.searchParams.get('error_code')||fragment.get('error_code')||url.searchParams.get('error')||fragment.get('error')||null;
}
