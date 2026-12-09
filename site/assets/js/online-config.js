// Public values only. Never put a secret/service-role key or OAuth credentials here.
// Configure a dedicated Supabase project before enabling online features.
export const onlineConfig = Object.freeze({
  url: '',
  publishableKey: '',
  providers: ['google', 'apple', 'azure', 'facebook', 'x'],
});
