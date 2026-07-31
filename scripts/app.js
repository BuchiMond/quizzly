/* =========================================================
   Quizzly — app.js
   UI Module + Event Handling Module: renders every screen,
   wires up all the buttons, and drives the QuizSession.
   This is the only file that touches the DOM directly.
   ========================================================= */

import { $, $$, escapeHtml, showToast } from './utils.js';
import { fetchQuestions, fetchLearnMore } from './api.js';
import { QuizSession } from './quiz.js';
import { renderResultsScreen } from './results.js';
import { renderHistoryScreen } from './history.js';
import { saveResult, getBestScore, clearHistory } from './storage.js';

/* ---------- Category data ---------- */
/* categoryId maps to the Open Trivia DB category IDs.        */
/* key maps to the matching offline JSON file in /data.       */

const CATEGORIES = [
  { key: 'science', name: 'Science', icon: '🔬', categoryId: 17, blurb: 'From the human body to outer space.' },
  { key: 'history', name: 'History', icon: '🏛️', categoryId: 23, blurb: 'Empires, revolutions, and turning points.' },
  { key: 'sports', name: 'Sports', icon: '⚽', categoryId: 21, blurb: 'Records, rules, and famous moments.' },
  { key: 'movies', name: 'Movies', icon: '🎬', categoryId: 11, blurb: 'Classics, blockbusters, and trivia.' },
];

const TIMER_CIRCUMFERENCE = 119.4; // matches r=19 in index.html's timer ring

const BACK_TARGETS = {
  difficulty: 'category',
  type: 'difficulty',
  history: 'category',
};

/* ---------- DOM refs ---------- */

const refs = {
  backBtn: $('#back-btn'),
  brandLink: $('#brand-link'),
  navHomeLink: $('#nav-home-link'),
  historyNavBtn: $('#history-nav-btn'),

  categoryGrid: $('#category-grid'),

  difficultyLabel: $('#difficulty-category-label'),
  difficultyList: $('#difficulty-list'),

  typeLabel: $('#type-category-label'),
  typeList: $('#type-list'),

  loadingText: $('#loading-text'),

  progressLabel: $('#quiz-progress-label'),
  progressFill: $('#quiz-progress-fill'),
  timerWrap: $('.timer-wrap'),
  timerRingFg: $('#timer-ring-fg'),
  timerValue: $('#timer-value'),
  sourceTag: $('#quiz-source-tag'),
  questionEl: $('#quiz-question'),
  optionsEl: $('#quiz-options'),
  learnMore: $('#learn-more'),
  learnMoreBody: $('#learn-more-body'),
  nextBtn: $('#next-question-btn'),

  scoreRingFg: $('#score-ring-fg'),
  scorePercent: $('#score-percent'),
  resultsTitle: $('#results-title'),
  resultsSub: $('#results-sub'),
  statCorrect: $('#stat-correct'),
  statWrong: $('#stat-wrong'),
  statTime: $('#stat-time'),
  retakeBtn: $('#retake-btn'),
  newQuizBtn: $('#new-quiz-btn'),

  historyList: $('#history-list'),
  historyEmpty: $('#history-empty'),
  clearHistoryBtn: $('#clear-history-btn'),
};

/* ---------- App state ---------- */

const state = {
  category: null,
  difficulty: null,
  type: null,
  currentScreen: 'category',
};

let session = null;

/* ---------- Screen navigation ---------- */

function goTo(screenName) {
  $$('.screen').forEach((el) => el.classList.toggle('active', el.dataset.screen === screenName));
  state.currentScreen = screenName;
  refs.backBtn.hidden = !BACK_TARGETS[screenName];
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

refs.backBtn.addEventListener('click', () => {
  const target = BACK_TARGETS[state.currentScreen];
  if (target) goTo(target);
});

function goHome() {
  abandonSessionIfAny();
  renderCategoryGrid();
  goTo('category');
}

refs.brandLink.addEventListener('click', (e) => {
  e.preventDefault();
  goHome();
});

refs.navHomeLink.addEventListener('click', (e) => {
  e.preventDefault();
  goHome();
});

function openHistory() {
  renderHistoryScreen({ list: refs.historyList, empty: refs.historyEmpty, clearBtn: refs.clearHistoryBtn });
  goTo('history');
}

refs.historyNavBtn.addEventListener('click', (e) => {
  e.preventDefault();
  openHistory();
});

refs.clearHistoryBtn.addEventListener('click', () => {
  const confirmed = window.confirm('Clear your entire quiz history? This can\u2019t be undone.');
  if (!confirmed) return;
  clearHistory();
  renderHistoryScreen({ list: refs.historyList, empty: refs.historyEmpty, clearBtn: refs.clearHistoryBtn });
  showToast('History cleared.');
});

/* ---------- Screen 1: Category ---------- */

function renderCategoryGrid() {
  refs.categoryGrid.innerHTML = '';
  CATEGORIES.forEach((cat) => {
    const best = getBestScore(cat.key);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'category-card';
    card.innerHTML = `
      ${best !== null ? `<span class="category-badge">Best ${best}%</span>` : ''}
      <span class="category-icon" aria-hidden="true">${cat.icon}</span>
      <span class="category-name">${escapeHtml(cat.name)}</span>
      <span class="category-blurb">${escapeHtml(cat.blurb)}</span>
    `;
    card.addEventListener('click', () => selectCategory(cat));
    refs.categoryGrid.appendChild(card);
  });
}

function selectCategory(cat) {
  state.category = cat;
  refs.difficultyLabel.textContent = cat.name;
  goTo('difficulty');
}

/* ---------- Screen 2: Difficulty ---------- */

$$('.choice-card', refs.difficultyList).forEach((btn) => {
  btn.addEventListener('click', () => {
    state.difficulty = btn.dataset.difficulty;
    refs.typeLabel.textContent = `${state.category.name} · ${capitalizeWord(state.difficulty)}`;
    goTo('type');
  });
});

/* ---------- Screen 3: Question type ---------- */

$$('.choice-card', refs.typeList).forEach((btn) => {
  btn.addEventListener('click', () => {
    state.type = btn.dataset.type;
    startQuizFlow();
  });
});

function capitalizeWord(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

/* ---------- Screen 4: Quiz ---------- */

async function startQuizFlow() {
  goTo('loading');
  refs.loadingText.textContent = `Fetching your ${state.category.name.toLowerCase()} quiz…`;

  try {
    const { source, questions } = await fetchQuestions({
      categoryId: state.category.categoryId,
      categoryKey: state.category.key,
      difficulty: state.difficulty,
      type: state.type,
    });

    if (!questions.length) {
      throw new Error('No questions came back for this combination.');
    }

    if (session) session.destroy();
    session = new QuizSession({
      category: state.category,
      difficulty: state.difficulty,
      type: state.type,
      questions,
      source,
      hooks: quizHooks,
    });

    goTo('quiz');
    refs.sourceTag.hidden = source !== 'local';
    session.start();
  } catch (err) {
    console.error('Quizzly: could not start the quiz.', err);
    showToast("Couldn't load that quiz. Please try again.");
    goTo('type');
  }
}

const quizHooks = {
  onQuestion(question, index, total) {
    refs.progressLabel.textContent = `Question ${index + 1} of ${total}`;
    refs.progressFill.style.width = `${((index + 1) / total) * 100}%`;
    refs.questionEl.textContent = question.question;
    refs.learnMore.hidden = true;
    refs.learnMoreBody.innerHTML = '';
    refs.nextBtn.hidden = true;
    renderOptions(question.options);
  },

  onTimerTick(secondsLeft, total) {
    refs.timerValue.textContent = secondsLeft;
    refs.timerWrap.classList.toggle('urgent', secondsLeft <= 5);
    const offset = TIMER_CIRCUMFERENCE * (1 - secondsLeft / total);
    refs.timerRingFg.style.strokeDashoffset = offset;
  },

  onAnswered({ question, index, selected, correctAnswer }) {
    markOptionButtons(correctAnswer, selected);
    refs.nextBtn.hidden = false;
    refs.nextBtn.textContent = index + 1 >= session.questions.length ? 'See Results' : 'Next Question';
    loadLearnMore(question, correctAnswer, index);
  },

  onFinish(summary) {
    saveResult({
      categoryKey: summary.category.key,
      categoryName: summary.category.name,
      icon: summary.category.icon,
      difficulty: summary.difficulty,
      type: summary.type,
      source: summary.source,
      correct: summary.correct,
      wrong: summary.wrong,
      total: summary.total,
      timeTakenSeconds: summary.timeTakenSeconds,
    });
    renderResultsScreen(refs, summary);
    goTo('results');
  },
};

function renderOptions(options) {
  refs.optionsEl.innerHTML = '';
  options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-btn';
    btn.dataset.value = opt;
    btn.innerHTML = `<span class="option-text">${escapeHtml(opt)}</span><span class="option-icon"></span>`;
    btn.addEventListener('click', () => session && session.submitAnswer(opt));
    refs.optionsEl.appendChild(btn);
  });
}

function markOptionButtons(correctAnswer, selected) {
  $$('.option-btn', refs.optionsEl).forEach((btn) => {
    btn.disabled = true;
    const value = btn.dataset.value;
    if (value === correctAnswer) {
      btn.classList.add('correct');
      setOptionIcon(btn, 'check');
    } else if (value === selected) {
      btn.classList.add('incorrect');
      setOptionIcon(btn, 'cross');
    } else {
      btn.classList.add('dim');
    }
  });
}

function setOptionIcon(btn, kind) {
  const icon = $('.option-icon', btn);
  if (!icon) return;
  icon.innerHTML =
    kind === 'check'
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

async function loadLearnMore(question, correctAnswer, indexAtCall) {
  // True/False answers don't make useful Wikipedia lookups — skip them.
  if (question.type === 'boolean') {
    refs.learnMore.hidden = true;
    return;
  }

  refs.learnMore.hidden = false;
  refs.learnMoreBody.innerHTML = '<p>Looking that up…</p>';

  const info = await fetchLearnMore(correctAnswer);

  // If the user already moved to the next question, don't overwrite it.
  if (!session || session.index !== indexAtCall) return;

  if (!info) {
    refs.learnMoreBody.innerHTML = '<p>No extra info available for this answer right now.</p>';
    return;
  }

  refs.learnMoreBody.innerHTML = `
    ${info.thumbnail ? `<img src="${info.thumbnail}" alt="">` : ''}
    <p>${escapeHtml(info.extract)}</p>
    ${info.url ? `<a href="${info.url}" target="_blank" rel="noopener">Read more on Wikipedia →</a>` : ''}
  `;
}

refs.nextBtn.addEventListener('click', () => {
  if (session) session.next();
});

/* ---------- Screen 6: Results ---------- */

refs.retakeBtn.addEventListener('click', () => startQuizFlow());

refs.newQuizBtn.addEventListener('click', goHome);

function abandonSessionIfAny() {
  if (session) {
    session.destroy();
    session = null;
  }
}

/* ---------- Init ---------- */

renderCategoryGrid();
goTo('category');
