import { freshProgress } from './engine.js';

const KEY = 'litere-vesele:v1';
const fallback = { language: 'ro', tileMode: false, progress: {} };

function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return parsed && typeof parsed === 'object' && parsed.progress && typeof parsed.progress === 'object'
      ? { ...fallback, ...parsed } : { ...fallback, progress: {} };
  } catch { return { ...fallback, progress: {} }; }
}

function write(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* Private mode / storage disabled: game still works. */ }
}

export function loadSettings() { const data = read(); return { language: data.language, tileMode: data.tileMode }; }
export function saveSettings(partial) { write({ ...read(), ...partial }); }
export function loadProgress(language) {
  const p = read().progress[language];
  return p ? { ...freshProgress(), ...p } : freshProgress();
}
export function saveProgress(language, progress) {
  const data = read();
  data.progress[language] = progress;
  write(data);
}
export function resetProgress(language) {
  const data = read();
  delete data.progress[language];
  write(data);
}
