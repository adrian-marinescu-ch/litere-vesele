import {loadPracticeContent} from './practice-cache.js';
const allowed = new Set(['ro', 'en']);
const dir = new URL('../../', import.meta.url);

export async function loadLanguage(code) {
  if (!allowed.has(code)) throw new Error(`Unsupported language: ${code}`);
  const [uiResult, content] = await Promise.all([
    fetch(new URL(`i18n/${code}.json`, dir)),
    loadPracticeContent(code),
  ]);
  if (!uiResult.ok) throw new Error(`Cannot load language: ${code}`);
  const ui=await uiResult.json();
  ui.categories={...ui.categories,...content.categories};
  // Keep old/temporarily unavailable category IDs readable.
  for(const q of content.pack.questions)if(!Object.hasOwn(ui.categories,q.category))ui.categories[q.category]=q.category;
  return {ui,pack:content.pack};
}

export function translate(ui, path, replacements = {}) {
  const value = path.split('.').reduce((obj, segment) => obj && Object.hasOwn(obj,segment)?obj[segment]:undefined, ui);
  if (typeof value !== 'string') return path.startsWith('categories.')?path.slice(11):path;
  return value.replace(/\{(\w+)\}/g, (_match, key) => String(replacements[key] ?? `{${key}}`));
}
