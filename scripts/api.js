/* =========================================================
   Quizzly — api.js
   API Module: talks to the Open Trivia Database for questions
   and the Wikipedia REST API for "Learn More" facts.
   Falls back to bundled /data/*.json quizzes if the live
   trivia API is unreachable, so the app still works offline.
   ========================================================= */

import { shuffle, decodeHTML } from './utils.js';

const OPENTDB_URL = 'https://opentdb.com/api.php';
const WIKI_SUMMARY_URL = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const FETCH_TIMEOUT_MS = 7000;

function withTimeout(promise, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

/**
 * Fetches 10 quiz questions for the given category/difficulty/type.
 * Tries the live Open Trivia DB API first; if that fails for any reason
 * (offline, rate limited, no matching questions), it quietly falls back
 * to the ready-made local JSON quiz for that category.
 *
 * Returns { source: 'live' | 'local', questions: NormalizedQuestion[] }
 */
export async function fetchQuestions({ categoryId, categoryKey, difficulty, type }) {
  try {
    const questions = await fetchLiveQuestions({ categoryId, difficulty, type });
    return { source: 'live', questions };
  } catch (err) {
    console.warn('Quizzly: live trivia API unavailable, using offline sample questions.', err);
    const questions = await fetchLocalQuestions({ categoryKey, difficulty, type });
    return { source: 'local', questions };
  }
}

async function fetchLiveQuestions({ categoryId, difficulty, type }) {
  const { signal, done } = withTimeout(null, FETCH_TIMEOUT_MS);
  const url = `${OPENTDB_URL}?amount=10&category=${categoryId}&difficulty=${difficulty}&type=${type}`;
  const res = await fetch(url, { signal }).finally(done);

  if (!res.ok) throw new Error(`Trivia API responded with ${res.status}`);

  const data = await res.json();
  if (data.response_code !== 0 || !Array.isArray(data.results) || data.results.length === 0) {
    throw new Error('Trivia API had no matching questions');
  }

  return data.results.map(normalizeLiveQuestion);
}

function normalizeLiveQuestion(raw) {
  const question = decodeHTML(raw.question);
  const correctAnswer = decodeHTML(raw.correct_answer);
  const options =
    raw.type === 'boolean'
      ? ['True', 'False']
      : shuffle([correctAnswer, ...raw.incorrect_answers.map(decodeHTML)]);

  return { question, type: raw.type, options, correctAnswer, difficulty: raw.difficulty };
}

async function fetchLocalQuestions({ categoryKey, difficulty, type }) {
  const res = await fetch(`data/${categoryKey}.json`);
  if (!res.ok) throw new Error(`Could not load offline quiz for "${categoryKey}"`);

  const data = await res.json();
  const matchingType = data.questions.filter((q) => q.type === type);

  // Prefer the exact difficulty, then top up with other difficulties
  // of the same question type so there's always something to play.
  const exact = shuffle(matchingType.filter((q) => q.difficulty === difficulty));
  const rest = shuffle(matchingType.filter((q) => q.difficulty !== difficulty));
  const picked = [...exact, ...rest].slice(0, 10);

  return picked.map((q) => ({
    question: q.question,
    type: q.type,
    options: q.type === 'boolean' ? ['True', 'False'] : shuffle([...q.options]),
    correctAnswer: q.answer,
    difficulty: q.difficulty,
  }));
}

/**
 * Looks up a short "Learn More" fact related to a question's correct answer,
 * via the Wikipedia REST API. Returns null if nothing useful was found —
 * callers should treat that as "skip this, no big deal", not an error.
 */
export async function fetchLearnMore(answerText) {
  const title = cleanForWiki(answerText);
  if (!title) return null;

  try {
    const { signal, done } = withTimeout(null, FETCH_TIMEOUT_MS);
    const res = await fetch(WIKI_SUMMARY_URL + encodeURIComponent(title), { signal }).finally(done);
    if (!res.ok) return null;

    const data = await res.json();
    if (!data.extract || data.type === 'disambiguation') return null;

    return {
      title: data.title,
      extract: data.extract,
      url: data.content_urls?.desktop?.page || null,
      thumbnail: data.thumbnail?.source || null,
    };
  } catch {
    return null;
  }
}

function cleanForWiki(text) {
  if (!text) return '';
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/\(.*?\)/g, '')
    .trim();
}
