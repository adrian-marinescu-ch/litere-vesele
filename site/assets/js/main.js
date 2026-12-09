import { setupOnline, rpc, profile, clearProfile } from './online.js';
import { ROUND_LENGTH, applyResult, awardRoundBadge, correctAnswerText, freshProgress, getPoints, isCorrect, selectQuestion, shuffledTiles, validatePack } from './engine.js';
import { loadLanguage, translate } from './i18n.js';
import { loadProgress, loadSettings, resetProgress, saveProgress, saveSettings } from './storage.js';

const $ = (id) => document.getElementById(id);
const BADGES = [
  { id: 'first', glyph: '🌱' },
  { id: 'five', glyph: '⚡' },
  { id: 'explorer', glyph: '🧭' },
  { id: 'master', glyph: '👑' },
  { id: 'perfect', glyph: '🏆' },
];
const settings = loadSettings();
const queryLanguage = new URLSearchParams(window.location.search).get('lang');
const state = {
  language: ['ro', 'en'].includes(queryLanguage) ? queryLanguage : (settings.language === 'en' ? 'en' : 'ro'),
  tileMode: Boolean(settings.tileMode),
  ui: null, pack: null, progress: freshProgress(), session: null,
  question: null, answer: null, locked: false, tiles: [], tileOrder: [],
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
function canSpeak() { return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function'; }
function stopSpeaking() { if (canSpeak()) window.speechSynthesis.cancel(); }
function speak(text) {
  if (!canSpeak()) return;
  stopSpeaking();
  const utterance = new window.SpeechSynthesisUtterance(text.replace(/_{3,}/g, state.language === 'ro' ? 'spațiu liber' : 'blank'));
  utterance.lang = state.language === 'ro' ? 'ro-RO' : 'en-US';
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}


// Safari's visual viewport also tracks the software keyboard.
function syncGameViewport() {
  const height = window.visualViewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty('--game-viewport', Math.floor(height) + 'px');
}
window.addEventListener('resize', syncGameViewport);
window.visualViewport?.addEventListener('resize', syncGameViewport);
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
    const mobile = window.matchMedia('(max-width:800px)').matches;
    sections.forEach((section,i)=>{section.hidden=mobile && i!==index;});
    $('sidebar').hidden=mobile && index===0;
    nav.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    if(index===3) $('languageSelect').focus();
    else if(!mobile) sections[index].scrollIntoView({block:'nearest'});
  }
  nav.querySelectorAll('button').forEach((b,i)=>b.addEventListener('click',()=>select(i)));
  if (!nav.dataset.ready) {
    window.matchMedia('(max-width:800px)').addEventListener('change',()=>nav.querySelector('button').click());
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
  setupOnline({language:()=>state.language,translate:tr,onPlay:async()=>{state.progress=freshProgress();renderStats();await freshSession();},onGuest:async()=>{state.progress=loadProgress(state.language);renderStats();await freshSession();}});
}

function renderStats() {
  setText('privacyNote',profile()?tr('online.onlineNote'):tr('privacyNote'));
  setText('footerNoTracking',state.language==='ro'?'Fără publicitate • Fără urmărire publicitară':'No ads • No advertising trackers');
  $('resetButton').hidden=Boolean(profile());
  const p = state.progress;
  $('xpValue').innerHTML = `${p.xp.toLocaleString(state.language)} <small>XP</small>`;
  $('levelValue').innerHTML = `${p.level} <small>/ 5</small>`;
  setText('streakValue', String(p.streak));
  setText('accuracyValue', `${p.attempts ? Math.round((p.correct / p.attempts) * 100) : 0}%`);
  $('levelTrack').innerHTML = Array.from({ length: 5 }, (_, i) => {
    const level = i + 1;
    const cls = level === p.level ? 'is-active' : level < p.level ? 'is-done' : '';
    const label = esc(tr('difficulty', { n: level }));
    return `<div class="level-step ${cls}" ${level === p.level ? 'aria-current="step"' : ''} title="${label}"><span class="level-dot">${level < p.level ? '✓' : level}</span><span>${esc(tr('difficulty', { n: level }))}</span></div>`;
  }).join('');
  $('badges').innerHTML = BADGES.map((badge) => {
    const hasIt = p.badges.includes(badge.id);
    const label = esc(tr(`badges.${badge.id}`));
    return `<div class="badge-card ${hasIt ? 'is-unlocked' : ''}" title="${label}" aria-label="${label}${hasIt ? ' ✓' : ''}"><span class="badge-glyph" aria-hidden="true">${badge.glyph}</span><span>${label}</span></div>`;
  }).join('');
}

function freshSession() {
  state.onlineSession=null;
  state.onlineAssisted=false;
  state.question=null;
  state.locked=true;
  state.tileMode=Boolean(loadSettings().tileMode);
  state.session = { count: 0, correct: 0, xp: 0, seen: [], lastId: null };
  return nextQuestion();
}

async function nextQuestion() {
  stopSpeaking();
  if(profile()) {
    const p=profile(), lang=state.language, session=state.session;
    state.locked=true;state.question=null;
    $('quizPanel').innerHTML='<p role="status">'+esc(tr('online.loading'))+'</p>';
    try {
      const d=await rpc('next',{p_profile:p.id,p_language:lang,p_session:state.onlineSession??null});
      if(profile()?.id!==p.id || state.language!==lang || state.session!==session)return;
      state.onlineSession=d.session;state.onlineNumber=d.number;state.onlineAssisted=d.assisted;state.progress=d.progress;state.session.count=d.count;state.session.correct=d.correct;state.session.xp=d.xp;renderStats();
      if(d.finished){showSummary();return;}
      state.question=d.question;state.answer=d.question.type==='multiple'?[]:'';state.locked=false;state.tileMode=false;state.tiles=[];state.tileOrder=[];state.optionOrder=shuffledOptions(d.question.options);renderQuestion();return;
    } catch(e){if(profile()?.id===p.id && state.language===lang && state.session===session)onlineFailure(e);return;}
  }
  stopSpeaking();
  const q = selectQuestion(state.pack.questions, state.progress.level, state.session.seen, state.session.lastId);
  if (!q) { showError(new Error('No questions found')); return; }
  state.question = q;
  state.answer = q.type === 'multiple' ? [] : '';
  state.locked = false;
  state.tiles = shuffledTiles(q.answer ?? '');
  state.optionOrder = shuffledOptions(q.options);
  state.tileOrder = [];
  renderQuestion();
}

function onlineFailure(e){
  const panel=$('quizPanel');panel.replaceChildren();const msg=document.createElement('p');msg.textContent=tr('online.'+(['BANK_NOT_READY','DAILY_LIMIT','SESSION_EXPIRED','AUTH_REQUIRED'].includes(e.message)?e.message:'error'));panel.append(msg);const b=document.createElement('button');b.className='primary-button';b.textContent=tr('online.guest');b.onclick=()=>{clearProfile();state.progress=loadProgress(state.language);renderStats();freshSession();};panel.append(b);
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
    <input class="spelling-input" id="spellingInput" type="text" inputmode="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${esc(tr('inputPlaceholder'))}" ${state.tileMode ? 'readonly' : ''} maxlength="100" aria-describedby="assistHelp"/>
    <div class="assist-row"><label class="assist-label"><input id="tileModeCheckbox" type="checkbox" ${state.tileMode ? 'checked' : ''}/>${esc(tr('assistLabel'))}</label><span class="assist-description" id="assistHelp">${esc(tr('assistDescription'))}</span></div>
    ${state.tileMode ? `<div class="tile-grid" id="tileGrid" role="group" aria-label="${esc(tr('assistLabel'))}">
      ${state.tiles.map((tile) => `<button type="button" class="letter-tile" data-tile="${tile.index}" aria-label="${esc(tile.letter === '-' ? (state.language === 'ro' ? 'cratimă' : 'hyphen') : tile.letter)}">${esc(tile.letter)}</button>`).join('')}
      <div class="tile-actions"><button type="button" class="tile-mini" id="undoTile">${esc(tr('undo'))}</button><button type="button" class="tile-mini" id="clearTiles">${esc(tr('clear'))}</button></div>
    </div>` : ''}
  </div>`;
}

function renderQuestion() {
  const q = state.question;
  const maxPoints = getPoints(q, state.progress.streak, q.type === 'spelling' && (state.tileMode || state.onlineAssisted));
  const percent = (state.session.count / ROUND_LENGTH) * 100;
  $('quizPanel').innerHTML = `
    <div class="quiz-top"><span class="question-counter">${profile()?`<span class="online-mode">${esc(tr("online.online"))} · </span>`:""}${esc(tr('questionCount', { current: state.session.count + 1, total: ROUND_LENGTH }))}</span><span class="question-points">${esc(tr('questionPoints', { points: maxPoints }))}</span></div>
    <div class="progress-track" role="progressbar" aria-label="${esc(tr('sessionLabel', { n: ROUND_LENGTH }))}" aria-valuemin="0" aria-valuemax="${ROUND_LENGTH}" aria-valuenow="${state.session.count}"><div class="progress-fill" style="width:${percent}%"></div></div>
    <div class="game-question-body"><div class="question-meta"><span class="category-tag">${esc(tr(`categories.${q.category}`))}</span><span class="difficulty-tag">${esc(tr('difficulty', { n: q.difficulty }))}</span></div>
    <div class="game-mascot" id="gameMascot" aria-hidden="true">📖</div><div class="question-title-row"><h3 class="question-heading" tabindex="-1" id="questionHeading">${esc(q.prompt)}</h3>${canSpeak() ? `<button type="button" class="listen-button" id="speakQuestion" aria-label="${esc(tr('listenQuestion'))}" title="${esc(tr('listenQuestion'))}">🔊 <span>${esc(tr('listenQuestion'))}</span></button>` : ''}</div>
    <p class="question-help">${esc(tr(`${q.type}Hint`))}</p>
    ${q.hint ? `<p class="question-clue"><span aria-hidden="true">💡</span> ${esc(q.hint)}</p>` : ''}
    ${inputHTML(q)}
    <div id="feedbackMount" aria-live="polite"></div></div>
    <div class="quiz-actions"><button id="checkAnswer" class="primary-button" type="button" disabled>${esc(tr('check'))} <span aria-hidden="true">↗</span></button><button id="nextAnswer" class="primary-button" type="button" hidden>${esc(tr('next'))}</button></div>`;

  $('speakQuestion')?.addEventListener('click', () => speak(q.prompt));

  if (q.type === 'spelling') {
    $('spellingInput').addEventListener('input', (e) => { state.answer = e.target.value; updateCheckAvailability(); });
    $('tileModeCheckbox').addEventListener('change', async (e) => {
      state.tileMode = e.target.checked;
      saveSettings({ tileMode: state.tileMode });
      state.answer = '';
      if(profile() && state.tileMode){state.locked=true;e.target.disabled=true;$('spellingInput').disabled=true;updateCheckAvailability();try{const p=profile();const tiles=await rpc('assist',{p_profile:p.id,p_session:state.onlineSession,p_number:state.onlineNumber});if(profile()?.id!==p.id || state.question!==q)return;state.onlineAssisted=true;state.locked=false;state.tiles=tiles.map((letter,index)=>({letter,index,used:false}));}catch(e){if(state.question===q)onlineFailure(e);return;}}else state.tiles = shuffledTiles(q.answer ?? '');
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

async function submitAnswer() {
  if (state.locked || $('checkAnswer').disabled) return;
  const q = state.question;
  const p=profile();let verified=null;
  if(p){state.locked=true;$('checkAnswer').disabled=true;$('quizPanel').querySelectorAll('input, [data-tile], #undoTile, #clearTiles').forEach(el=>el.disabled=true);try{verified=await rpc('submit',{p_profile:p.id,p_session:state.onlineSession,p_number:state.onlineNumber,p_question:q.id,p_answer:state.answer});if(profile()?.id!==p.id || state.question!==q)return;}catch(e){if(profile()?.id!==p.id || state.question!==q)return;state.locked=false;$('quizPanel').querySelectorAll('input, [data-tile], #undoTile, #clearTiles').forEach(el=>el.disabled=false);if(q.type==='spelling'&&state.tileMode)updateTileInput();else updateCheckAvailability();let msg=$('onlineSubmitError');if(!msg){msg=document.createElement('p');msg.id='onlineSubmitError';msg.setAttribute('role','alert');$('feedbackMount').append(msg);}msg.textContent=tr('online.'+(['DAILY_LIMIT','SESSION_EXPIRED','AUTH_REQUIRED'].includes(e.message)?e.message:'error'));return;}}
  const correct = verified ? verified.correct : isCorrect(q, state.answer);
  const assisted = q.type === 'spelling' && state.tileMode;
  const points = verified ? verified.points : correct ? getPoints(q, state.progress.streak, assisted) : 0;
  const previousLevel = state.progress.level;
  const previousBadges = state.progress.badges.length;
  state.progress = verified ? verified.progress : applyResult(state.progress, { correct, points });
  state.session.count = verified ? verified.count : state.session.count+1;
  state.session.correct = verified ? verified.roundCorrect : state.session.correct+Number(correct);
  state.session.xp = verified ? verified.roundXP : state.session.xp+points;
  state.session.seen.push(q.id);
  state.session.lastId = q.id;
  state.locked = true;
  if(!profile()) saveProgress(state.language, state.progress);
  renderStats();

  const mascot=$('gameMascot');
  mascot.textContent=correct?'🤩':'💡';pulse('gameMascot');
  const fill=$('quizPanel').querySelector('.progress-fill');
  fill.style.width=(state.session.count/ROUND_LENGTH*100)+'%';
  fill.parentElement.setAttribute('aria-valuenow',String(state.session.count));
  if(correct){celebrate();pulse('xpValue');pulse('streakValue');}
  if(state.progress.level!==previousLevel)pulse('levelValue');
  if(state.progress.badges.length>previousBadges)pulse('badges');
  const answer = verified ? verified.answer : correctAnswerText(q);
  if(verified)q.explanation=verified.explanation;
  const mainFeedback = correct ? esc(tr('earned', { n: points })) : `<strong>${esc(tr('correctLabel', { answer }))}</strong>`;
  $('feedbackMount').innerHTML = `<div class="feedback ${correct ? 'success' : 'retry'}">
    <div class="feedback-title"><span aria-hidden="true">${correct ? '🌟' : '💡'}</span>${esc(tr(correct ? 'correctTitle' : 'wrongTitle'))}</div>
    <p>${mainFeedback}</p><p><strong>${esc(tr('explanationLabel'))}</strong> ${esc(q.explanation)}</p><p class="read-aloud-tip">${esc(tr('readAloudPrompt'))}</p>
    ${canSpeak() ? `<button type="button" class="listen-button" id="speakExplanation" aria-label="${esc(tr('listenExplanation'))}" title="${esc(tr('listenExplanation'))}">🔊</button>` : ''}
  </div>`;
  if(verified){const line=document.createElement('p');line.textContent=tr('online.rankedPoints')+': '+verified.rankedPoints;$('feedbackMount').append(line);}
  if(state.progress.level>previousLevel){
    const reward=document.createElement('p');reward.textContent='🏆 '+tr('difficulty',{n:state.progress.level});reward.className='game-pulse';$('feedbackMount').append(reward);
  }
  $('speakExplanation')?.addEventListener('click', () => speak(q.explanation));
  $('quizPanel').querySelectorAll('input').forEach((input) => { input.disabled = true; });
  $('quizPanel').querySelectorAll('[data-tile], #undoTile, #clearTiles').forEach((b) => { b.disabled = true; });
  $('checkAnswer').hidden = true;
  $('nextAnswer').hidden = false;
  $('nextAnswer').textContent = tr(state.session.count >= ROUND_LENGTH ? 'finish' : 'next');
  announce(tr(correct ? 'correctTitle' : 'wrongTitle'));
  if (window.matchMedia('(max-width:800px)').matches) {
    // Replace the answered exercise with its explanation rather than stacking two screens.
    const body = $('quizPanel').querySelector('.game-question-body');
    const feedback = $('feedbackMount');
    [...body.children].forEach(child => { if(child !== feedback && child.id !== 'gameMascot') child.hidden = true; });
    body.scrollTop = 0;
  }
}

function showSummary() {
  stopSpeaking();
  if(!profile()){state.progress = awardRoundBadge(state.progress, state.session);saveProgress(state.language, state.progress);}
  renderStats();
  const s = state.session;
  const perfectish = s.correct >= 8;
  $('quizPanel').innerHTML = `
    <div class="summary"><div class="summary-trophy" aria-hidden="true">${perfectish ? '🏆' : '🌈'}</div>
    <h3 id="questionHeading" tabindex="-1">${esc(tr('summaryTitle'))}</h3>
    <p>${esc(tr(perfectish ? 'summaryGreat' : 'summaryKeep'))}</p>
    <div class="summary-stats"><div class="summary-stat"><strong>${s.correct}/${ROUND_LENGTH}</strong><span>${esc(tr('summaryCorrect'))}</span></div><div class="summary-stat"><strong>+${s.xp}</strong><span>${esc(tr('summaryEarned'))}</span></div><div class="summary-stat"><strong>${state.progress.level}</strong><span>${esc(tr('summaryLevel'))}</span></div></div>
    <button class="primary-button" id="newRound" type="button">${esc(tr('playAgain'))}</button></div>`;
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
  stopSpeaking();
  const dropdown = $('languageSelect');
  dropdown.disabled = true;
  try {
    const loaded = await loadLanguage(code);
    validatePack(loaded.pack);
    state.language = code;
    state.ui = loaded.ui;
    state.pack = loaded.pack;
    state.progress = profile()?freshProgress():loadProgress(code);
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
  if(profile())return;
  resetProgress(state.language);
  state.progress = freshProgress();
  renderStats();
  freshSession();
});
switchLanguage(state.language);
