import { ROUND_LENGTH, maxLevelForPack, clamp, applyResult, awardRoundBadge, correctAnswerText, freshProgress, getPoints, isCorrect, revealExplanation, selectQuestion, shuffledTiles, validatePack } from './engine.js';
import { loadLanguage, translate } from './i18n.js';
import { loadProgress, loadSettings, resetProgress, saveProgress, saveSettings } from './storage.js';

const $ = (id) => document.getElementById(id);
const BADGES = [
  { id: 'first', glyph: '🌱' },
  { id: 'five', glyph: '⚡' },
  { id: 'explorer', glyph: '🧭' },
  { id: 'master', glyph: '👑' },
  { id: 'perfect', glyph: '🏆' },
  { id: 'expert', glyph: '🦉', minMaxLevel: 8 },
  { id: 'legend', glyph: '💎', minMaxLevel: 10 },
  { id: 'precision', glyph: '🎯', minMaxLevel: 7 },
  { id: 'elite', glyph: '🏅', minMaxLevel: 10 },
  { id: 'century', glyph: '💯' },
  { id: 'explanationExplorer', glyph: '🔎' },
];
const settings = loadSettings();
const queryLanguage = new URLSearchParams(window.location.search).get('lang');
const state = {
  language: ['ro', 'en'].includes(queryLanguage) ? queryLanguage : (settings.language === 'en' ? 'en' : 'ro'),
  tileMode: Boolean(settings.tileMode),
  ui: null, pack: null, progress: freshProgress(), session: null,
  question: null, answer: null, locked: false, tiles: [], tileOrder: [],
  explanation: { revealed: false, awardedXP: 0 },
};

function shuffledOptions(options = []) {
  const items = [...options];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
}
function tr(key, params) { return translate(state.ui, key, params); }
function setText(id, value) { const el = $(id); if (el) el.textContent = value; }
function announce(text) { setText('screenReaderStatus', text); }


// Keep JS navigation, keyboard handling and CSS on the same breakpoint,
// including touch phones whose landscape width is greater than 800px.
const MOBILE_GAME_QUERY = '(max-width:800px), (max-width:1024px) and (hover:none) and (pointer:coarse)';
const mobileGame = window.matchMedia(MOBILE_GAME_QUERY);

// The visual viewport follows the software keyboard and Safari's toolbars.
// Do not resize/reposition the page in response to accessibility pinch zoom.
function syncGameViewport() {
  const viewport = window.visualViewport;
  const zoomed = (viewport?.scale ?? 1) > 1.01;
  const height = zoomed ? window.innerHeight : (viewport?.height ?? window.innerHeight);
  const offset = zoomed ? 0 : (viewport?.offsetTop ?? 0);
  const root = document.documentElement;
  const typing = document.activeElement?.id === 'spellingInput' && !document.activeElement.readOnly;
  root.style.setProperty('--game-viewport', Math.floor(height) + 'px');
  root.style.setProperty('--game-viewport-offset', Math.max(0, Math.floor(offset)) + 'px');
  root.classList.toggle('game-short', height <= 620);
  root.classList.toggle('game-tiny', height <= 410);
  root.classList.toggle('game-keyboard', mobileGame.matches && !zoomed && typing &&
    (height < 500 || window.innerHeight - height > 100));
}
window.addEventListener('resize', syncGameViewport);
window.visualViewport?.addEventListener('resize', syncGameViewport);
window.visualViewport?.addEventListener('scroll', syncGameViewport);
document.addEventListener('focusin', syncGameViewport);
document.addEventListener('focusout', () => requestAnimationFrame(syncGameViewport));
mobileGame.addEventListener('change', syncGameViewport);
syncGameViewport();

function setupGameNav() {
  let nav = $('gameNav');
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'gameNav'; nav.className = 'game-nav';
    $('main').append(nav);
  }
  const labels = state.language === 'ro' ? ['Joacă','Niveluri','Premii','Setări'] : ['Play','Levels','Rewards','Settings'];
  const icons = ['🎮','🗺️','🏆','⚙️'];
  nav.setAttribute('aria-label', tr('navAria'));
  nav.innerHTML = labels.map((label,i)=>'<button type="button" aria-pressed="'+(i===0)+'"><span aria-hidden="true" style="font-size:24px">'+icons[i]+'</span><span>'+label+'</span></button>').join('');
  const sections = [document.querySelector('.quiz-wrap'),document.querySelector('.journey-card'),document.querySelector('.badges-card'),document.querySelector('.privacy-row')];
  function select(index) {
    const mobile = mobileGame.matches;
    sections.forEach((section,i)=>{section.hidden=mobile && i!==index;});
    $('sidebar').hidden=mobile && index===0;
    nav.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    if(index===3) $('languageSelect').focus();
    else if(!mobile) sections[index].scrollIntoView({block:'nearest'});
  }
  nav.querySelectorAll('button').forEach((b,i)=>b.addEventListener('click',()=>select(i)));
  if (!nav.dataset.ready) {
    mobileGame.addEventListener('change',()=>nav.querySelector('button').click());
    nav.dataset.ready='true';
  }
  select(0);
}
function celebrate() {
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const burst=document.createElement('div');burst.className='game-burst';burst.setAttribute('aria-hidden','true');
  for(let i=0;i<16;i++){
    const star=document.createElement('i');star.textContent=['⭐','✦','✨'][i%3];
    const a=i*Math.PI/8, d=90+Math.random()*110;
    star.style.setProperty('--dx',Math.cos(a)*d+'px');star.style.setProperty('--dy',Math.sin(a)*d+'px');star.style.setProperty('--rot',i*45+'deg');burst.append(star);
  }
  document.body.append(burst);setTimeout(()=>burst.remove(),900);
}
function pulse(id) {
  const el=$(id);if(!el)return;el.classList.remove('game-pulse');void el.offsetWidth;el.classList.add('game-pulse');
}
function renderStaticCopy() {
  document.documentElement.lang = state.language;
  document.title = tr('siteTitle');
  for (const id of [
    'brandSubtitle','languageLabel','safeTag','heroEyebrow','heroDescription','heroPill1','heroPill2',
    'xpLabel','levelLabel','streakLabel','accuracyLabel','quizKicker','quizSectionTitle',
    'journeyTitle','journeyDescription','journeyFooter','badgesTitle','badgesDescription',
    'tipTitle','tipDescription','privacyNote','resetButton','footerMessage','footerNoTracking',
  ]) setText(id, tr(id));
  $('heroTitle').innerHTML = `${esc(tr('heroLine1'))}<br><em>${esc(tr('heroLine2'))}</em>`;
  setText('skipLink', tr('skipLink'));
  for (const [id, key] of [['topBar','navAria'],['brandLink','homeAria'],['statGrid','statsAria'],['sidebar','sidebarAria'],['levelTrack','levelTrackAria']]) $(id).setAttribute('aria-label', tr(key));
  $('languageSelect').value = state.language;
  $('languageSelect').setAttribute('aria-label', tr('languageLabel'));
  setText('sessionLabel', tr('sessionLabel', { n: ROUND_LENGTH }));
  setupGameNav();
}

function renderStats() {
  const p = state.progress;
  const maxLevel = maxLevelForPack(state.pack);
  $('xpValue').innerHTML = `${p.xp.toLocaleString(state.language)} <small>XP</small>`;
  $('levelValue').innerHTML = `${p.level} <small>/ ${maxLevel}</small>`;
  setText('streakValue', String(p.streak));
  setText('accuracyValue', `${p.attempts ? Math.round((p.correct / p.attempts) * 100) : 0}%`);
  $('levelTrack').innerHTML = Array.from({ length: maxLevel }, (_, i) => {
    const level = i + 1;
    const cls = level === p.level ? 'is-active' : level < p.level ? 'is-done' : '';
    const label = esc(tr('difficulty', { n: level }));
    return `<div class="level-step ${cls}" ${level === p.level ? 'aria-current="step"' : ''} title="${label}"><span class="level-dot">${level < p.level ? '✓' : level}</span><span>${esc(tr('difficulty', { n: level }))}</span></div>`;
  }).join('');
  $('badges').innerHTML = BADGES.filter(badge => (badge.minMaxLevel ?? 1) <= maxLevel).map((badge) => {
    const hasIt = p.badges.includes(badge.id);
    const label = esc(tr(`badges.${badge.id}`));
    return `<div class="badge-card ${hasIt ? 'is-unlocked' : ''}" title="${label}" aria-label="${label}${hasIt ? ' ✓' : ''}"><span class="badge-glyph" aria-hidden="true">${badge.glyph}</span><span>${label}</span></div>`;
  }).join('');
}

function freshSession() {
  // The generated deployment checks for updates without interrupting play.
  if (window.litereVeseleUpdate?.applyPending()) return;
  state.session = { count: 0, correct: 0, xp: 0, seen: [], lastId: null, explanationsViewed: 0 };
  nextQuestion();
}

function nextQuestion() {
  const q = selectQuestion(state.pack.questions, state.progress.level, state.session.seen, state.session.lastId);
  if (!q) { showError(new Error('No questions found')); return; }
  state.question = q;
  state.answer = q.type === 'multiple' ? [] : '';
  state.locked = false;
  state.explanation = { revealed: false, awardedXP: 0 };
  state.tiles = shuffledTiles(q.answer ?? '');
  state.optionOrder = shuffledOptions(q.options);
  state.tileOrder = [];
  renderQuestion();
}

function inputHTML(q) {
  if (q.type === 'single' || q.type === 'multiple') {
    const inputType = q.type === 'single' ? 'radio' : 'checkbox';
    return `<div class="option-list" role="group" aria-label="${esc(tr(q.type + 'Hint'))}">
      ${state.optionOrder.map((o) => `<label class="option"><input type="${inputType}" name="choice" value="${esc(o.id)}"/><span>${esc(o.text)}</span></label>`).join('')}
    </div>`;
  }
  return `<div class="spelling-area">
    <label class="spelling-label" for="spellingInput">${esc(tr('inputLabel'))}</label>
    <input class="spelling-input" id="spellingInput" type="text" inputmode="text" enterkeyhint="send" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${esc(tr('inputPlaceholder'))}" ${state.tileMode ? 'readonly' : ''} maxlength="100" aria-describedby="assistHelp"/>
    <div class="assist-row"><label class="assist-label"><input id="tileModeCheckbox" type="checkbox" ${state.tileMode ? 'checked' : ''}/>${esc(tr('assistLabel'))}</label><span class="assist-description" id="assistHelp">${esc(tr('assistDescription'))}</span></div>
    ${state.tileMode ? `<div class="tile-grid" id="tileGrid" role="group" aria-label="${esc(tr('assistLabel'))}">
      ${state.tiles.map((tile) => `<button type="button" class="letter-tile" data-tile="${tile.index}" aria-label="${esc(tile.letter === '-' ? (state.language === 'ro' ? 'cratimă' : 'hyphen') : tile.letter)}">${esc(tile.letter)}</button>`).join('')}
      <div class="tile-actions"><button type="button" class="tile-mini" id="undoTile">${esc(tr('undo'))}</button><button type="button" class="tile-mini" id="clearTiles">${esc(tr('clear'))}</button></div>
    </div>` : ''}
  </div>`;
}

function currentQuestionPoints() {
  if (state.locked) return state.explanation.awardedXP;
  return getPoints(state.question, state.progress.streak,
    state.question.type === 'spelling' && state.tileMode, state.explanation.revealed);
}

function renderExplanationControl() {
  const mount = $('explanationControl');
  if (state.explanation.revealed) {
    mount.innerHTML = `<div class="explanation-detail"><p id="revealedExplanation" tabindex="-1"><strong>${esc(tr('explanationLabel'))}</strong> ${esc(state.question.explanation)}</p><span class="explanation-note">${esc(tr('explanationNoXP'))}</span></div>`;
    return;
  }
  const points = currentQuestionPoints();
  const label = points > 0 ? tr('showExplanationCost', { n: points }) : tr('showExplanation');
  mount.innerHTML = `<button id="showExplanation" type="button" class="explanation-button" aria-describedby="explanationWarning"><span aria-hidden="true">💡</span> ${esc(label)}</button><span id="explanationWarning" class="explanation-note">${esc(tr(state.locked ? (points > 0 ? 'explanationAfterWarning' : 'explanationNoXP') : 'explanationBeforeWarning'))}</span>`;
  $('showExplanation').addEventListener('click', openExplanation);
}

function openExplanation() {
  if (state.explanation.revealed) return;
  const previousBadges = state.progress.badges.length;
  const result = revealExplanation(state.progress, state.session, state.explanation);
  state.progress = result.progress;
  state.session = result.session;
  state.explanation = result.attempt;
  saveProgress(state.language, state.progress);
  renderStats();
  setText('questionPoints', tr('questionPoints', { points: 0 }));
  if ($('earnedFeedback')) setText('earnedFeedback', tr('earned', { n: 0 }));
  renderExplanationControl();
  $('revealedExplanation')?.focus({ preventScroll: true });
  if (mobileGame.matches) $('revealedExplanation')?.scrollIntoView({ block: 'nearest' });
  announce(tr('explanationNoXP'));
  if (state.progress.badges.length > previousBadges) pulse('badges');
}

function renderQuestion() {
  const q = state.question;
  const maxPoints = currentQuestionPoints();
  const percent = (state.session.count / ROUND_LENGTH) * 100;
  $('quizPanel').innerHTML = `
    <div class="quiz-top"><span class="question-counter">${esc(tr('questionCount', { current: state.session.count + 1, total: ROUND_LENGTH }))}</span><span class="question-points" id="questionPoints">${esc(tr('questionPoints', { points: maxPoints }))}</span></div>
    <div class="progress-track" role="progressbar" aria-label="${esc(tr('sessionLabel', { n: ROUND_LENGTH }))}" aria-valuemin="0" aria-valuemax="${ROUND_LENGTH}" aria-valuenow="${state.session.count}"><div class="progress-fill" style="width:${percent}%"></div></div>
    <div class="game-question-body"><div class="question-meta"><span class="category-tag">${esc(tr(`categories.${q.category}`))}</span><span class="difficulty-tag">${esc(tr('difficulty', { n: q.difficulty }))}</span></div>
    <div class="game-mascot" id="gameMascot" aria-hidden="true">📖</div><div class="question-title-row"><h3 class="question-heading" tabindex="-1" id="questionHeading">${esc(q.prompt)}</h3></div>
    <p class="question-help">${esc(tr(`${q.type}Hint`))}</p>
    ${q.hint ? `<p class="question-clue"><span aria-hidden="true">💡</span> ${esc(q.hint)}</p>` : ''}
    ${inputHTML(q)}
    <div id="explanationControl" class="explanation-control"></div>
    <div id="feedbackMount" aria-live="polite"></div></div>
    <div class="quiz-actions"><button id="checkAnswer" class="primary-button" type="button" disabled>${esc(tr('check'))} <span aria-hidden="true">↗</span></button><button id="nextAnswer" class="primary-button" type="button" hidden>${esc(tr('next'))}</button></div>`;


  if (q.type === 'spelling') {
    $('spellingInput').addEventListener('input', (e) => { state.answer = e.target.value; updateCheckAvailability(); });
    $('spellingInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing && !$('spellingInput').readOnly) {
        event.preventDefault();
        submitAnswer();
      }
    });
    $('tileModeCheckbox').addEventListener('change', (e) => {
      state.tileMode = e.target.checked;
      saveSettings({ tileMode: state.tileMode });
      state.answer = '';
      state.tiles = shuffledTiles(q.answer);
      state.tileOrder = [];
      renderQuestion();
    });
    if (state.tileMode) {
      $('tileGrid').querySelectorAll('[data-tile]').forEach((button) => {
        button.addEventListener('click', () => {
          const tile = state.tiles[Number(button.dataset.tile)];
          if (tile.used || state.locked) return;
          tile.used = true;
          state.tileOrder.push(tile.index);
          updateTileInput();
        });
      });
      $('undoTile').addEventListener('click', () => {
        const last = state.tileOrder.pop();
        if (last !== undefined) state.tiles[last].used = false;
        updateTileInput();
      });
      $('clearTiles').addEventListener('click', () => {
        state.tileOrder = [];
        state.tiles.forEach((tile) => { tile.used = false; });
        updateTileInput();
      });
      updateTileInput();
    }
  } else {
    $('quizPanel').querySelectorAll('input[name="choice"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (q.type === 'single') state.answer = input.value;
        else state.answer = [...$('quizPanel').querySelectorAll('input[name="choice"]:checked')].map((item) => item.value);
        updateCheckAvailability();
      });
    });
  }
  renderExplanationControl();
  $('checkAnswer').addEventListener('click', submitAnswer);
  $('nextAnswer').addEventListener('click', () => {
    if (state.session.count >= ROUND_LENGTH) showSummary();
    else nextQuestion();
    $('questionHeading')?.focus({ preventScroll: true });
  });
}

function updateTileInput() {
  state.answer = state.tileOrder.map((index) => state.tiles[index].letter).join('');
  $('spellingInput').value = state.answer;
  $('tileGrid').querySelectorAll('[data-tile]').forEach((button) => {
    button.disabled = state.tiles[Number(button.dataset.tile)].used;
  });
  $('undoTile').disabled = state.tileOrder.length === 0;
  $('clearTiles').disabled = state.tileOrder.length === 0;
  updateCheckAvailability();
}

function updateCheckAvailability() {
  $('checkAnswer').disabled = state.locked || (Array.isArray(state.answer) ? state.answer.length === 0 : !String(state.answer).trim());
}

function submitAnswer() {
  if (state.locked || $('checkAnswer').disabled) return;
  const q = state.question;
  const correct = isCorrect(q, state.answer);
  const assisted = q.type === 'spelling' && state.tileMode;
  const points = correct ? getPoints(q, state.progress.streak, assisted, state.explanation.revealed) : 0;
  state.explanation.awardedXP = points;
  const previousLevel = state.progress.level;
  const previousBadges = state.progress.badges.length;
  state.progress = applyResult(state.progress, { correct, points, difficulty: q.difficulty, maxLevel: maxLevelForPack(state.pack) });
  state.session.count += 1;
  state.session.correct += Number(correct);
  state.session.xp += points;
  state.session.seen.push(q.id);
  state.session.lastId = q.id;
  state.locked = true;
  setText('questionPoints', tr('questionPoints', { points }));
  saveProgress(state.language, state.progress);
  renderStats();

  const mascot=$('gameMascot');
  mascot.textContent=correct?'🤩':'💡';pulse('gameMascot');
  const fill=$('quizPanel').querySelector('.progress-fill');
  fill.style.width=(state.session.count/ROUND_LENGTH*100)+'%';
  fill.parentElement.setAttribute('aria-valuenow',String(state.session.count));
  if(correct){celebrate();if(points > 0)pulse('xpValue');pulse('streakValue');}
  if(state.progress.level!==previousLevel)pulse('levelValue');
  if(state.progress.badges.length>previousBadges)pulse('badges');
  const answer = correctAnswerText(q);
  const mainFeedback = correct ? esc(tr('earned', { n: points })) : `<strong>${esc(tr('correctLabel', { answer }))}</strong>`;
  $('feedbackMount').innerHTML = `<div class="feedback ${correct ? 'success' : 'retry'}">
    <div class="feedback-title"><span aria-hidden="true">${correct ? '🌟' : '💡'}</span>${esc(tr(correct ? 'correctTitle' : 'wrongTitle'))}</div>
    <p ${correct ? 'id="earnedFeedback"' : ''}>${mainFeedback}</p>
  </div>`;
  // Move the same explanation control into feedback (including on mobile).
  $('feedbackMount').querySelector('.feedback').append($('explanationControl'));
  renderExplanationControl();
  if(state.progress.level>previousLevel){
    const reward=document.createElement('p');reward.textContent='🏆 '+tr('difficulty',{n:state.progress.level});reward.className='game-pulse';$('feedbackMount').append(reward);
  }
  $('quizPanel').querySelectorAll('input').forEach((input) => { input.disabled = true; });
  $('quizPanel').querySelectorAll('[data-tile], #undoTile, #clearTiles').forEach((b) => { b.disabled = true; });
  $('checkAnswer').hidden = true;
  $('nextAnswer').hidden = false;
  $('nextAnswer').textContent = tr(state.session.count >= ROUND_LENGTH ? 'finish' : 'next');
  announce(tr(correct ? 'correctTitle' : 'wrongTitle'));
  // CSS controls the compact feedback view, so rotation/resize also works
  // after submission. Keep the action row visible and release the keyboard.
  const body = $('quizPanel').querySelector('.game-question-body');
  body.classList.add('is-answered');
  if (mobileGame.matches) body.scrollTop = 0;
  $('nextAnswer').focus({ preventScroll: true });
  syncGameViewport();
}

function showSummary() {
  state.progress = awardRoundBadge(state.progress, state.session);
  saveProgress(state.language, state.progress);
  renderStats();
  const s = state.session;
  const perfectish = s.correct >= 8;
  $('quizPanel').innerHTML = `
    <div class="summary"><div class="summary-trophy" aria-hidden="true">${perfectish ? '🏆' : '🌈'}</div>
    <h3 id="questionHeading" tabindex="-1">${esc(tr('summaryTitle'))}</h3>
    <p>${esc(tr(perfectish ? 'summaryGreat' : 'summaryKeep'))}</p>
    <div class="summary-stats"><div class="summary-stat"><strong>${s.correct}/${ROUND_LENGTH}</strong><span>${esc(tr('summaryCorrect'))}</span></div><div class="summary-stat"><strong>+${s.xp}</strong><span>${esc(tr('summaryEarned'))}</span></div><div class="summary-stat"><strong>${state.progress.level}</strong><span>${esc(tr('summaryLevel'))}</span></div></div>
    </div><div class="quiz-actions"><button class="primary-button" id="newRound" type="button">${esc(tr('playAgain'))}</button></div>`;
  $('newRound').addEventListener('click', () => { freshSession(); $('questionHeading')?.focus({ preventScroll: true }); });
  $('questionHeading').focus({ preventScroll: true });
  if(perfectish) celebrate();
}

function showError(error) {
  console.error(error);
  $('quizPanel').innerHTML = `<div class="error-message" role="alert"><p>${esc(state.ui ? tr('error') : 'Nu am putut încărca jocul. / Unable to load the game.')}</p><button class="outline-button" id="reloadGame" type="button">${esc(state.ui ? tr('retry') : 'Reîncarcă / Reload')}</button></div>`;
  $('reloadGame').addEventListener('click', () => location.reload());
}

async function switchLanguage(code) {
  const dropdown = $('languageSelect');
  dropdown.disabled = true;
  try {
    const loaded = await loadLanguage(code);
    validatePack(loaded.pack);
    state.language = code;
    state.ui = loaded.ui;
    state.pack = loaded.pack;
    state.progress = loadProgress(code);
    state.progress.level = clamp(state.progress.level, 1, maxLevelForPack(state.pack));
    saveSettings({ language: code });
    const url = new URL(window.location.href);
    url.searchParams.set('lang', code);
    window.history.replaceState(null, '', url);
    renderStaticCopy();
    renderStats();
    freshSession();
  } catch (error) {
    showError(error);
    dropdown.value = state.language;
  } finally { dropdown.disabled = false; }
}

$('languageSelect').addEventListener('change', (event) => switchLanguage(event.target.value));
$('resetButton').addEventListener('click', () => {
  if (!state.ui || !window.confirm(tr('resetConfirm'))) return;
  resetProgress(state.language);
  state.progress = freshProgress();
  renderStats();
  freshSession();
});
switchLanguage(state.language);
