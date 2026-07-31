/* =========================================================
   Quizzly — quiz.js
   Quiz Logic Module: runs one quiz attempt from question 1 to
   the results screen — current question, scoring, and the
   per-question countdown timer. Talks to the rest of the app
   only through the `hooks` callbacks passed in at creation.
   ========================================================= */

export const QUESTION_SECONDS = 20;

export class QuizSession {
  /**
   * @param {object} config
   * @param {object} config.category   - { key, name, icon, categoryId }
   * @param {string} config.difficulty - 'easy' | 'medium' | 'hard'
   * @param {string} config.type       - 'multiple' | 'boolean'
   * @param {Array}  config.questions  - normalized questions from api.js
   * @param {string} config.source     - 'live' | 'local'
   * @param {object} config.hooks      - { onQuestion, onTimerTick, onAnswered, onFinish }
   */
  constructor({ category, difficulty, type, questions, source, hooks }) {
    this.category = category;
    this.difficulty = difficulty;
    this.type = type;
    this.questions = questions;
    this.source = source;
    this.hooks = hooks;

    this.index = 0;
    this.correctCount = 0;
    this.wrongCount = 0;
    this.answered = false;

    this._timerId = null;
    this._secondsLeft = QUESTION_SECONDS;
    this._startedAt = null;
  }

  start() {
    this._startedAt = Date.now();
    this._showCurrentQuestion();
  }

  /** Called by the UI when the user picks an option (or null if time runs out). */
  submitAnswer(selectedOption) {
    if (this.answered) return;
    this.answered = true;
    this._clearTimer();

    const question = this.questions[this.index];
    const isCorrect = selectedOption !== null && selectedOption === question.correctAnswer;
    if (isCorrect) this.correctCount += 1;
    else this.wrongCount += 1;

    this.hooks.onAnswered({
      question,
      index: this.index,
      total: this.questions.length,
      selected: selectedOption,
      correct: isCorrect,
      correctAnswer: question.correctAnswer,
      timedOut: selectedOption === null,
    });
  }

  /** Advances to the next question, or finishes the quiz if that was the last one. */
  next() {
    this.index += 1;
    if (this.index >= this.questions.length) {
      this._finish();
    } else {
      this._showCurrentQuestion();
    }
  }

  destroy() {
    this._clearTimer();
  }

  _showCurrentQuestion() {
    this.answered = false;
    this._secondsLeft = QUESTION_SECONDS;
    const question = this.questions[this.index];
    this.hooks.onQuestion(question, this.index, this.questions.length);
    this._startTimer();
  }

  _startTimer() {
    this._clearTimer();
    this.hooks.onTimerTick(this._secondsLeft, QUESTION_SECONDS);
    this._timerId = setInterval(() => {
      this._secondsLeft -= 1;
      this.hooks.onTimerTick(Math.max(0, this._secondsLeft), QUESTION_SECONDS);
      if (this._secondsLeft <= 0) {
        this._clearTimer();
        this.submitAnswer(null); // time's up — counts as wrong
      }
    }, 1000);
  }

  _clearTimer() {
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  _finish() {
    const timeTakenSeconds = Math.round((Date.now() - this._startedAt) / 1000);
    this.hooks.onFinish({
      category: this.category,
      difficulty: this.difficulty,
      type: this.type,
      source: this.source,
      correct: this.correctCount,
      wrong: this.wrongCount,
      total: this.questions.length,
      timeTakenSeconds,
    });
  }
}
