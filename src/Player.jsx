import { useEffect, useRef, useState } from 'react';
import { TOPICS } from './data.js';
import { advanceRun, FORMATS, LEVELS, recordAnswer, startRun } from './engine.js';
import { updateStudio } from './store.js';
import { Alert, digit, External, Media, Stage } from './ui.jsx';

const letters = ['А', 'Б', 'В', 'Г'];

function compact(run) {
  const ids = new Set(run.answers.map(answer => answer.questionId));
  return { ...run, quiz: { ...run.quiz, questions: run.quiz.questions.filter(question => ids.has(question.id)) } };
}

function QuestionSources({ topic, question }) {
  const source = topic.sources.find(item => item.id === question.sourceId);
  return <div className="game-sources">
    {source && <External url={source.url}>{source.publisher} · {source.title}</External>}
    {question.image && <External url={question.image.page}>Изображение и лицензия</External>}
  </div>;
}

export function Player({ quiz, state, go }) {
  const [notice, setNotice] = useState('');
  const [restart, setRestart] = useState(false);
  const titleRef = useRef(null);
  const feedbackRef = useRef(null);
  const run = state.runs[quiz.id];
  const topic = TOPICS.find(item => item.id === quiz.topicId);
  const question = run?.quiz.questions.find(item => item.id === run.questionId);
  const feedback = run?.phase === 'feedback' ? run.answers.at(-1) : null;

  function begin() {
    try {
      updateStudio(state => ({
        ...state, runs: { ...state.runs, [quiz.id]: startRun(state.quizzes[quiz.id], state.adaptation) },
      }));
      setNotice('');
      setRestart(false);
    } catch (error) {
      setNotice(error.message);
    }
  }

  useEffect(() => {
    if (!run?.questionId || feedback) return;
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [run?.questionId, feedback]);

  useEffect(() => {
    if (feedback) feedbackRef.current?.focus({ preventScroll: true });
  }, [feedback]);

  function choose(index) {
    try {
      updateStudio(state => {
        const active = state.runs[quiz.id];
        if (!active || active.questionId !== question.id || active.phase !== 'asking') return state;
        const next = recordAnswer(active, state.adaptation, index);
        return { ...state, adaptation: next.adaptation, runs: { ...state.runs, [quiz.id]: next.run } };
      });
      setNotice('');
    } catch (error) {
      setNotice(error.message);
    }
  }

  useEffect(() => {
    if (!question || feedback) return undefined;
    function keys(event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !/^[1-4]$/.test(event.key)) return;
      if (event.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
      const selection = Number(event.key) - 1;
      if (question.options[selection] !== undefined) choose(selection);
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });

  function advance() {
    try {
      const updated = updateStudio(state => {
        const active = state.runs[quiz.id];
        if (!active || active.questionId !== question.id) return state;
        const next = advanceRun(active, state.adaptation);
        const runs = { ...state.runs, [quiz.id]: next };
        if (next.phase !== 'complete') return { ...state, runs };
        delete runs[quiz.id];
        return { ...state, runs, attempts: [compact(next), ...state.attempts].slice(0, 30) };
      });
      if (updated.attempts.some(attempt => attempt.id === run.id)) go(`/result/${run.id}`);
      setNotice('');
    } catch (error) {
      setNotice(error.message);
    }
  }

  if (!run) return <Stage className="container game-start">
    <div className={`game-start-cover game-start-cover--${topic.id}`}><Media image={topic.images[0]} decorative eager /></div>
    <div className="game-start-copy">
      <span className="eyebrow">{topic.title} / Выпуск {digit(quiz.order)}</span>
      <h1>{quiz.title}<span>.</span></h1>
      <p>{quiz.intro} За правильный ответ начисляется один балл.</p>
      <div className="game-start-meta">{quiz.plan.length} вопр. · {state.adaptation.enabled ? 'Адаптивная сложность' : `Уровень «${LEVELS[quiz.level]}»`}</div>
      <button className="button button--primary" onClick={begin}>Начать игру</button>
      {notice && <Alert retry={begin}>{notice}</Alert>}
    </div>
  </Stage>;

  if (!question) return <Stage className="container game-wrap"><Alert retry={begin} retryLabel="Начать заново">Сохранённый вопрос не удалось открыть.</Alert></Stage>;

  const current = feedback ? run.answers.length : run.answers.length + 1;
  const total = run.quiz.plan.length;
  const score = run.answers.filter(answer => answer.correct).length;
  return <Stage className="container game-wrap">
    <div className="game-line">
      <div><span className="eyebrow">{topic.title}</span><strong>{run.quiz.title}</strong></div>
      <div className="game-count"><strong>{digit(current)}</strong><span> / {digit(total)}</span></div>
      <div className="game-score"><span>Баллы</span><strong>{score}</strong></div>
    </div>
    <div className="game-progress" role="progressbar" aria-label="Отвечено вопросов" aria-valuenow={run.answers.length} aria-valuemax={total}>
      {run.quiz.plan.map((_, index) => <span className={index < run.answers.length ? 'complete' : index === current - 1 ? 'current' : ''} key={index} />)}
    </div>
    <div className={`game-prompt ${question.image ? 'game-prompt--visual' : ''}`} key={question.id}>
      <div className="game-content">
        <p className="eyebrow"><span className="status-dot status-dot--on" /> {FORMATS[question.format]} · {LEVELS[question.level]}</p>
        <h1 ref={titleRef} tabIndex="-1">{question.prompt}</h1>
        <div className="game-options" aria-label="Варианты ответа">
          {question.options.map((option, index) => {
            const correct = feedback && index === question.correct;
            const wrong = feedback && !feedback.correct && index === feedback.selection;
            return <button type="button" className={`game-option ${correct ? 'game-option--correct' : ''} ${wrong ? 'game-option--wrong' : ''}`}
              key={index} disabled={!!feedback} onClick={() => choose(index)}>
              <span className="option-letter" aria-hidden="true">{letters[index]}</span><span>{option}</span>
              {correct && <span className="answer-indicator">Верный ответ</span>}
              {wrong && <span className="answer-indicator">Ваш выбор</span>}
            </button>;
          })}
        </div>
      </div>
      {question.image && <div className="game-photo">
        <Media image={question.image} reveal eager alt={question.image.playerAlt || 'Изображение для визуального вопроса'} />
        <p>{question.image.credit}</p>
      </div>}
    </div>
    {notice && <Alert>{notice}</Alert>}
    {feedback && <section className="game-feedback" aria-label="Разбор ответа">
      <div ref={feedbackRef} tabIndex="-1">
        <h2>{feedback.correct ? 'Точно.' : 'Есть ответ.'}</h2>
        <p>{question.explanation}</p>
        <QuestionSources topic={topic} question={question} />
        {current < total && <p className="feedback-level">{feedback.adaptationEnabled ? 'Цель следующего вопроса' : 'Уровень выпуска'} · {LEVELS[feedback.nextTarget]}</p>}
      </div>
      <button className="button button--primary" onClick={advance}>{current < total ? 'Дальше' : 'Смотреть результат'}</button>
    </section>}
    <div className="game-utility">
      <button className="text-button" onClick={() => setRestart(value => !value)}>Начать заново</button>
      {restart && <div className="restart-confirm"><span>Текущий результат будет сброшен.</span><button className="text-button" onClick={begin}>Сбросить попытку</button></div>}
    </div>
  </Stage>;
}

const pluralPoints = value => value === 1 ? 'балл' : value >= 2 && value <= 4 ? 'балла' : 'баллов';

export function Result({ attempt }) {
  const topic = TOPICS.find(item => item.id === attempt.quiz.topicId);
  const score = attempt.answers.filter(answer => answer.correct).length;
  return <Stage className="container result-page">
    <section className="result-hero">
      <div>
        <div className="eyebrow">{topic.title} / {attempt.quiz.title}</div>
        <h1>Результат<span>.</span></h1>
        <p>Один балл за каждый правильный ответ.</p>
        <div className="result-actions">
          <a className="button button--primary" href={`#/play/${attempt.quiz.id}`}>Сыграть снова</a>
          <a className="button button--outline" href="#/adaptation">Посмотреть адаптацию</a>
        </div>
      </div>
      <div className="result-score"><strong>{score}<span>/{attempt.answers.length}</span></strong><span>{pluralPoints(score)}</span></div>
    </section>
    <section className="result-review">
      <div className="data-heading"><h2>Разбор ответов</h2><span>Версия выпуска {attempt.quiz.revision}</span></div>
      <ol>
        {attempt.answers.map((answer, index) => {
          const question = attempt.quiz.questions.find(item => item.id === answer.questionId);
          return <li key={answer.questionId}>
            <span className="result-index">{digit(index + 1)}</span>
            <div>
              <p className="eyebrow">{FORMATS[question.format]} · {LEVELS[answer.actual]}</p>
              <h3>{question.prompt}</h3>
              <p>{answer.correct ? `Ваш ответ: ${question.options[answer.selection]}.` : `Ваш ответ: ${question.options[answer.selection]}. Верный: ${question.options[question.correct]}.`}</p>
              <p>{question.explanation}</p>
              <QuestionSources topic={topic} question={question} />
            </div>
            <span className={`signal-token ${answer.correct ? 'signal-token--correct' : ''}`}>{answer.correct ? '+1' : '0'}</span>
          </li>;
        })}
      </ol>
    </section>
  </Stage>;
}
