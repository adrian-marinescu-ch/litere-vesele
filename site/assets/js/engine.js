/** Pure quiz logic; intentionally language-agnostic. */
export const ROUND_LENGTH = 10;
export const MAX_LEVEL = 10;
export const EXPLANATION_BADGE_THRESHOLD = 5;
export const maxLevelForPack = (pack) => Math.max(1, ...pack.questions.map(q => q.difficulty));

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Do not strip diacritics or internal spacing: exact orthography matters. */
export function normalizeAnswer(value) {
  return String(value ?? '').normalize('NFC').trim().toLowerCase();
}

export function isCorrect(question, response) {
  if (question.type === 'spelling') {
    return normalizeAnswer(response) === normalizeAnswer(question.answer);
  }
  if (question.type === 'single') return response === question.correct;
  if (question.type === 'multiple') {
    if (!Array.isArray(response)) return false;
    const expected = new Set(question.correct);
    const received = new Set(response);
    return expected.size === received.size && [...expected].every((id) => received.has(id));
  }
  throw new Error(`Unknown question type: ${question.type}`);
}

export function correctAnswerText(question) {
  if (question.type === 'spelling') return question.answer;
  const ids = question.type === 'single' ? [question.correct] : question.correct;
  return ids.map((id) => question.options.find((item) => item.id === id)?.text ?? id).join(' · ');
}

export function getPoints(question, currentStreak, assisted = false, explanationRevealed = false) {
  if (explanationRevealed) return 0;
  const base = 10 + question.difficulty * 5;
  const streakBonus = 1 + Math.min(currentStreak, 5) * 0.1;
  return Math.round(base * streakBonus * (assisted ? 0.8 : 1));
}

export function freshProgress() {
  return { xp: 0, level: 1, attempts: 0, correct: 0, streak: 0, wrongStreak: 0, bestStreak: 0, completedRounds: 0, badges: [], recent: [], difficultyCorrect: {}, explanationsViewed: 0 };
}

const BADGE_CONDITIONS = {
  first: (p) => p.correct >= 1,
  five: (p) => p.bestStreak >= 5,
  explorer: (p) => p.attempts >= 25,
  master: (p) => p.level >= 5,
  expert: (p) => p.level >= 8,
  legend: (p) => p.level >= 10,
  precision: (p) => [7,8,9,10].reduce((n,d)=>n+(p.difficultyCorrect[d] ?? 0),0) >= 25,
  elite: (p) => (p.difficultyCorrect[10] ?? 0) >= 10,
  century: (p) => p.correct >= 100,
  perfect: (_p, round) => round?.count === ROUND_LENGTH && round.correct === ROUND_LENGTH,
};

/** Reveal once per displayed question. Before grading, the revealed flag makes XP
 * zero; after grading, remove only the XP credited for this question.
 * The round and lifetime counters count each displayed question at most once.
 * Correctness, streak, level and existing achievement history are unchanged.
 * @param {ReturnType<typeof freshProgress>} progress
 * @param {{xp: number, explanationsViewed?: number}} session
 * @param {{revealed: boolean, awardedXP: number}} attempt
 */
export function revealExplanation(progress, session, attempt) {
  if (attempt.revealed) return { progress, session, attempt };
  const removedXP = attempt.awardedXP;
  const nextSession = { ...session, xp: session.xp - removedXP, explanationsViewed: (session.explanationsViewed ?? 0) + 1 };
  const nextProgress = {
    ...progress,
    xp: progress.xp - removedXP,
    explanationsViewed: (progress.explanationsViewed ?? 0) + 1,
    badges: [...(progress.badges ?? [])],
  };
  if (nextSession.explanationsViewed >= EXPLANATION_BADGE_THRESHOLD && !nextProgress.badges.includes('explanationExplorer')) {
    nextProgress.badges.push('explanationExplorer');
  }
  return { progress: nextProgress, session: nextSession, attempt: { revealed: true, awardedXP: 0 } };
}

/** Increase a level after 3 successive right answers; decrease after 2 wrong. */
export function applyResult(progress, { correct, points = 0, round = null, maxLevel = MAX_LEVEL, difficulty = null }) {
  const p = { ...freshProgress(), ...progress, badges: [...(progress.badges ?? [])], recent: [...(progress.recent ?? [])] };
  p.difficultyCorrect = { ...(p.difficultyCorrect ?? {}) };
  if (correct && Number.isInteger(difficulty) && difficulty >= 1 && difficulty <= maxLevel) p.difficultyCorrect[difficulty] = (p.difficultyCorrect[difficulty] ?? 0) + 1;
  p.level = clamp(p.level, 1, maxLevel);
  p.attempts += 1;
  p.correct += Number(correct);
  p.streak = correct ? p.streak + 1 : 0;
  p.wrongStreak = correct ? 0 : (p.wrongStreak ?? 0) + 1;
  p.bestStreak = Math.max(p.bestStreak, p.streak);
  p.xp += correct ? points : 0;
  p.recent.push(Boolean(correct));
  p.recent = p.recent.slice(-12);
  // Level updates rely on the current ending streak, without oscillating rapidly.
  if (correct && p.streak % 3 === 0) p.level = clamp(p.level + 1, 1, maxLevel);
  if (!correct && p.wrongStreak % 2 === 0) {
    p.level = clamp(p.level - 1, 1, MAX_LEVEL);
  }
  for (const [badge, test] of Object.entries(BADGE_CONDITIONS)) {
    if (test(p, round) && !p.badges.includes(badge)) p.badges.push(badge);
  }
  return p;
}

export function awardRoundBadge(progress, round) {
  const p = { ...progress, badges: [...(progress.badges ?? [])], completedRounds: (progress.completedRounds ?? 0) + 1 };
  if (BADGE_CONDITIONS.perfect(p, round) && !p.badges.includes('perfect')) p.badges.push('perfect');
  return p;
}

/** Pick unseen questions near current difficulty; do not repeat until necessary. */
export function selectQuestion(bank, level, seenIds = [], lastId = null, random = Math.random) {
  const seen = new Set(seenIds);
  const unseen = bank.filter((q) => !seen.has(q.id) && q.id !== lastId);
  const candidates = unseen.length ? unseen : bank.filter((q) => q.id !== lastId);
  if (!candidates.length) return bank[0] ?? null;
  const distance = Math.min(...candidates.map((q) => Math.abs(q.difficulty - level)));
  const nearby = candidates.filter((q) => Math.abs(q.difficulty - level) === distance);
  return nearby[Math.floor(random() * nearby.length)];
}

/** Shuffle response-only character tiles; duplicates are intentional. */
export function shuffledTiles(answer, random = Math.random) {
  const letters = Array.from(String(answer).normalize('NFC'));
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  // Avoid accidentally showing the solution unchanged unless it cannot be scrambled.
  if (letters.join('') === answer && new Set(letters).size > 1) letters.reverse();
  return letters.map((letter, index) => ({ index, letter, used: false }));
}

export function validatePack(pack) {
  if (!pack || !Array.isArray(pack.questions) || !pack.questions.length) throw new Error('Empty question pack');
  const ids = new Set();
  for (const q of pack.questions) {
    if (!q.id || ids.has(q.id)) throw new Error(`Duplicate or missing ID: ${q.id}`);
    ids.add(q.id);
    if (!Number.isInteger(q.difficulty) || q.difficulty < 1 || q.difficulty > MAX_LEVEL) throw new Error(`Invalid difficulty: ${q.id}`);
    if (!q.prompt || !q.explanation || !q.category) throw new Error(`Incomplete question: ${q.id}`);
    if (q.type === 'spelling') {
      if (typeof q.answer !== 'string' || !q.answer.trim()) throw new Error(`Invalid spelling answer: ${q.id}`);
    } else if (['single', 'multiple'].includes(q.type)) {
      if (!Array.isArray(q.options) || q.options.length < 2) throw new Error(`Missing choices: ${q.id}`);
      const opts = new Set(q.options.map((o) => o.id));
      if (opts.size !== q.options.length) throw new Error(`Duplicate choice: ${q.id}`);
      const correct = q.type === 'single' ? [q.correct] : q.correct;
      if (!Array.isArray(correct) || !correct.length || correct.some((c) => !opts.has(c))) throw new Error(`Invalid correct choice: ${q.id}`);
    } else throw new Error(`Invalid question type: ${q.id}`);
  }
  return true;
}
