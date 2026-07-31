/* =========================================================
   Quizzly — history.js
   Renders the "Quiz History" screen from data in storage.js.
   ========================================================= */

import { getHistory } from './storage.js';
import { formatTime, formatShortDate, capitalize, escapeHtml } from './utils.js';

export function renderHistoryScreen(refs) {
  const history = getHistory();
  refs.list.innerHTML = '';

  if (!history.length) {
    refs.empty.hidden = false;
    refs.clearBtn.hidden = true;
    return;
  }

  refs.empty.hidden = true;
  refs.clearBtn.hidden = false;

  history.forEach((item) => {
    const percent = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
    const scoreClass = percent >= 50 ? 'history-score-good' : 'history-score-bad';

    const el = document.createElement('div');
    el.className = 'history-item';
    el.innerHTML = `
      <div class="history-icon" aria-hidden="true">${item.icon || '📝'}</div>
      <div class="history-info">
        <div class="history-title">${escapeHtml(item.categoryName)} · ${capitalize(item.difficulty)}</div>
        <div class="history-meta">${formatShortDate(item.date)} · ${item.correct}/${item.total} correct · ${formatTime(item.timeTakenSeconds)}</div>
      </div>
      <div class="history-score ${scoreClass}">${percent}%</div>
    `;
    refs.list.appendChild(el);
  });
}
