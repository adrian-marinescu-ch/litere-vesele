const allowed = new Set(['ro', 'en']);
const dir = new URL('../../', import.meta.url);

export async function loadLanguage(code) {
  if (!allowed.has(code)) throw new Error(`Unsupported language: ${code}`);
  const [uiResult, packResult] = await Promise.all([
    fetch(new URL(`i18n/${code}.json`, dir)),
    fetch(new URL(`content/${code}.json`, dir)),
  ]);
  if (!uiResult.ok || !packResult.ok) throw new Error(`Cannot load language: ${code}`);
  return { ui: await uiResult.json(), pack: await packResult.json() };
}

export function translate(ui, path, replacements = {}) {
  const value = path.split('.').reduce((obj, segment) => obj?.[segment], ui);
  if (typeof value !== 'string') return path;
  return value.replace(/\{(\w+)\}/g, (_match, key) => String(replacements[key] ?? `{${key}}`));
}
