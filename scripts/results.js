/* =========================================================
   Quizzly — results.js
   Renders the results screen: score ring, stats, and a
   message that matches how well the user did.
   ========================================================= */

import { formatTime } from './utils.js';

const RING_CIRCUMFERENCE = 377; // 2 * PI * 60 (matches the SVG r=60 in index.html)

export function renderResultsScreen(refs, summary) {
  const percent = summary.total > 0 ? Math.round((summary.correct / summary.total) * 100) : 0;

  const offset = RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * percent) / 100;
  // Reset first so the fill animation replays every time results are shown.
  refs.scoreRingFg.style.transition = 'none';
  refs.scoreRingFg.style.strokeDashoffset = RING_CIRCUMFERENCE;
  // Force reflow, then animate to the real value.
  void refs.scoreRingFg.getBoundingClientRect();
  refs.scoreRingFg.style.transition = '';
  requestAnimationFrame(() => {
    refs.scoreRingFg.style.strokeDashoffset = offset;
  });

  refs.scorePercent.textContent = `${percent}%`;
  refs.statCorrect.textContent = summary.correct;
  refs.statWrong.textContent = summary.wrong;
  refs.statTime.textContent = formatTime(summary.timeTakenSeconds);

  const { title, sub } = getMessage(percent);
  refs.resultsTitle.textContent = title;
  refs.resultsSub.textContent = sub;
}

function getMessage(percent) {
  if (percent === 100) return { title: 'Perfect score!', sub: "You didn't miss a single one." };
  if (percent >= 80) return { title: 'Great job!', sub: 'You really know this topic.' };
  if (percent >= 50) return { title: 'Nice work!', sub: "Solid effort — a bit more practice and you'll master it." };
  return { title: 'Keep practicing!', sub: 'Every quiz is a chance to learn something new.' };
}
