import { useState } from 'react';
import { TOPICS } from './data.js';
import { FORMATS, LEVELS, nextQuestion, newAdaptation } from './engine.js';
import { updateStudio } from './store.js';
import { Alert, digit, External, Media, Stage } from './ui.jsx';

const mechanics = {
  basics: 'Текст',
  frames: 'Изображения',
  details: 'Текст',
  vouch: 'Верно / неверно',
  mix: 'Смешанный формат',
};

const topicFor = id => TOPICS.find(topic => topic.id === id);

function QuizStatus({ quiz }) {
  return <span className={`quiz-status ${quiz.status === 'ready' ? 'quiz-status--ready' : ''}`}>
    <i className="status-dot" /> {quiz.status === 'ready' ? 'Готов к публикации' : 'Черновик'}
  </span>;
}

export function Library({ state, route }) {
  const allQuizzes = Object.values(state.quizzes);
  const topics = TOPICS.filter(topic => allQuizzes.some(quiz => quiz.topicId === topic.id));
  const selected = topics.find(topic => topic.id === route[1]) || topics[0];
  const quizzes = allQuizzes.filter(quiz => quiz.topicId === selected?.id).sort((a, b) => a.order - b.order);

  return <Stage className="container secondary-page">
    <section className="page-intro">
      <div>
        <p className="eyebrow kicker"><span className="printer-rule" /> Редакция</p>
        <h1>Опросники<span>.</span></h1>
      </div>
      <p className="intro-copy">Редактируйте вопросы, проверяйте источники и запускайте игровые версии.</p>
    </section>
    {!selected ? <section className="empty-panel">
      <span className="empty-print" aria-hidden="true"><i /><i /><i /></span>
      <h2>Первый выпуск ещё впереди</h2>
      <p>Откройте материалы любой темы и соберите пять опросников.</p>
      <a className="button button--primary" href="#/">Выбрать тему</a>
    </section> : <>
      {topics.length > 1 && <nav className="filters" aria-label="Выпуски по темам">
        {topics.map(topic => <a href={`#/library/${topic.id}`} aria-current={topic.id === selected.id ? 'page' : undefined} key={topic.id}>{topic.title}</a>)}
      </nav>}
      <section className="issue-layout">
        <aside className={`issue-cover issue-cover--${selected.id}`}>
          <Media key={selected.id} image={selected.images[0]} decorative />
          <div className="issue-caption"><span className="eyebrow">{selected.category} / 5 опросников</span><h2>{selected.title}</h2></div>
          <a className="text-button" href={`#/topics/${selected.id}/materials`}>Материалы выпуска</a>
        </aside>
        <div className="issue-list">
          {quizzes.map(quiz => <article className="issue-row" key={quiz.id}>
            <span className="issue-index">{digit(quiz.order)}</span>
            <div className="issue-info">
              <div className="eyebrow">{mechanics[quiz.id.split('.').at(-1)]} · {quiz.plan.length} вопр.</div>
              <h3>{quiz.title}</h3>
              <p>{quiz.intro}</p>
            </div>
            <div className="issue-actions">
              <QuizStatus quiz={quiz} />
              <div>
                <a className="button button--outline" href={`#/edit/${quiz.id}`}>Править</a>
                <a className="button button--primary" href={`#/play/${quiz.id}`}>{state.runs[quiz.id] ? 'Продолжить' : 'Играть'}</a>
              </div>
            </div>
          </article>)}
        </div>
      </section>
    </>}
  </Stage>;
}

function draftFrom(question) {
  return {
    prompt: question.prompt, options: [...question.options], correct: question.correct,
    explanation: question.explanation, sourceId: question.sourceId,
  };
}

function QuestionForm({ question, quiz, topic }) {
  const [values, setValues] = useState(() => draftFrom(question));
  const [notice, setNotice] = useState(null);
  const [savedVersion, setSavedVersion] = useState(question.updatedAt);
  const source = topic.sources.find(item => item.id === values.sourceId);
  const change = (field, value) => {
    setValues(current => ({ ...current, [field]: value }));
    setNotice(null);
  };

  function save(event) {
    event.preventDefault();
    const clean = {
      ...values, prompt: values.prompt.trim(), explanation: values.explanation.trim(),
      options: values.options.map(option => option.trim()),
    };
    if (!clean.prompt || !clean.explanation || clean.options.some(option => !option)) {
      setNotice({ error: true, message: 'Заполните вопрос, все ответы и пояснение.' });
      return;
    }
    if (new Set(clean.options.map(option => option.toLocaleLowerCase('ru'))).size !== clean.options.length) {
      setNotice({ error: true, message: 'Варианты ответа должны отличаться.' });
      return;
    }
    try {
      const updatedAt = new Date().toISOString();
      updateStudio(state => {
        const current = state.quizzes[quiz.id];
        const stored = current.questions.find(item => item.id === question.id);
        if (stored.updatedAt !== savedVersion) throw new Error('Вопрос изменился в другой вкладке. Откройте его заново, чтобы увидеть правку.');
        const questions = current.questions.map(item => item.id === question.id ? { ...item, ...clean, updatedAt } : item);
        return {
          ...state,
          quizzes: {
            ...state.quizzes,
            [quiz.id]: { ...current, questions, status: 'draft', revision: current.revision + 1, updatedAt },
          },
        };
      });
      setSavedVersion(updatedAt);
      setValues(clean);
      setNotice({ error: false, message: 'Правка сохранена и появится в новом прохождении.' });
    } catch (error) {
      setNotice({ error: true, message: error.message });
    }
  }

  return <form className="question-form" onSubmit={save}>
    <div className="form-meta"><span>{FORMATS[question.format]}</span><span>{LEVELS[question.level]} сложность</span></div>
    <div className="field"><label htmlFor="edit-prompt">Вопрос</label>
      <textarea id="edit-prompt" required value={values.prompt} maxLength={300} rows={2} onChange={event => change('prompt', event.target.value)} />
    </div>
    {question.image && <figure className="editor-photo">
      <Media image={question.image} />
      <figcaption><External url={question.image.page}>Оригинал изображения</External> · {question.image.credit} · {question.image.license}</figcaption>
    </figure>}
    <fieldset className="answer-fields">
      <legend>Варианты и правильный ответ</legend>
      {values.options.map((option, index) => <div className={`answer-field ${values.correct === index ? 'answer-field--correct' : ''}`} key={index}>
        <input type="radio" name="correct-option" aria-label={`Вариант ${index + 1} — верный`}
          checked={values.correct === index} onChange={() => change('correct', index)} />
        <input type="text" aria-label={`Вариант ${index + 1}`} required value={option} maxLength={140} readOnly={question.format === 'boolean'} onChange={event =>
          change('options', values.options.map((item, position) => position === index ? event.target.value : item))} />
      </div>)}
    </fieldset>
    <div className="field"><label htmlFor="edit-explanation">Пояснение к ответу</label>
      <textarea id="edit-explanation" required value={values.explanation} maxLength={600} rows={3} onChange={event => change('explanation', event.target.value)} />
    </div>
    <div className="field"><label htmlFor="edit-source">Источник факта</label>
      <select id="edit-source" value={values.sourceId} onChange={event => change('sourceId', event.target.value)}>
        {topic.sources.map(item => <option key={item.id} value={item.id}>{item.publisher} · {item.title}</option>)}
      </select>
    </div>
    {source && <div className="proof"><p>{source.excerpt}</p><External url={source.url}>Открыть источник</External></div>}
    <div className="saved-bar">
      <button className="button button--primary" type="submit">Сохранить вопрос</button>
      {notice && <span role={notice.error ? 'alert' : 'status'}>{notice.message}</span>}
    </div>
  </form>;
}

export function Editor({ quiz, state }) {
  const topic = topicFor(quiz.topicId);
  const likely = nextQuestion(quiz, [], state.adaptation.enabled ? state.adaptation.level : quiz.level);
  const [questionId, setQuestionId] = useState(likely?.id ?? quiz.questions[0].id);
  const [message, setMessage] = useState('');
  const question = quiz.questions.find(item => item.id === questionId) || quiz.questions[0];
  const ordered = [...quiz.questions].sort((a, b) => Number(b.id === likely?.id) - Number(a.id === likely?.id));

  function setStatus() {
    try {
      updateStudio(state => {
        const current = state.quizzes[quiz.id];
        const status = current.status === 'ready' ? 'draft' : 'ready';
        return { ...state, quizzes: { ...state.quizzes, [quiz.id]: { ...current, status } } };
      });
      setMessage(quiz.status === 'ready' ? 'Выпуск возвращён в черновики.' : 'Готовность к публикации сохранена.');
    } catch (error) {
      setMessage(error.message);
    }
  }

  return <Stage className="container editor-page">
    <a className="back-link" href={`#/library/${topic.id}`}>К выпускам темы</a>
    <section className="page-intro editor-intro">
      <div><p className="eyebrow">{topic.title} / Выпуск {digit(quiz.order)}</p><h1>{quiz.title}<span>.</span></h1></div>
      <div className="editor-state"><QuizStatus quiz={quiz} /><span className="eyebrow">Версия {quiz.revision}</span></div>
    </section>
    <div className="editor-layout">
      <aside className="question-index">
        <div className="data-heading"><h2>Вопросы</h2><span>{quiz.questions.length} в банке</span></div>
        <p>В игру попадёт {quiz.plan.length} из них. Текущая сложность определяет порядок.</p>
        <div className="question-index-list">
          {ordered.map(item => <button key={item.id} type="button" aria-pressed={item.id === question.id} onClick={() => setQuestionId(item.id)}>
            <span className="eyebrow">{item.id === likely?.id ? 'Первый при текущих настройках' : FORMATS[item.format]}</span>
            <span>{item.prompt}</span>
          </button>)}
        </div>
      </aside>
      <QuestionForm key={question.id} question={question} quiz={quiz} topic={topic} />
    </div>
    <section className="publish-bar">
      <div><h2>Готовность выпуска</h2><p>Проверьте формулировки и источники, прежде чем отмечать выпуск готовым. Каждая правка возвращает статус черновика.</p>{message && <p role="status">{message}</p>}</div>
      <button className="button button--outline" onClick={setStatus}>{quiz.status === 'ready' ? 'Вернуть в черновики' : 'Отметить готовым'}</button>
      <a className="button button--primary" href={`#/play/${quiz.id}`}>Открыть игру</a>
    </section>
  </Stage>;
}

export function Adaptation({ state }) {
  const { adaptation } = state;
  const [message, setMessage] = useState(null);
  const [confirm, setConfirm] = useState(false);

  function mutate(transform, success) {
    try {
      updateStudio(state => ({ ...state, adaptation: transform(state.adaptation) }));
      setMessage(success);
      setConfirm(false);
    } catch (error) {
      setMessage(error.message);
    }
  }

  return <Stage className="container secondary-page">
    <section className="page-intro">
      <div><p className="eyebrow kicker"><span className="printer-rule" /> Настройки игрока</p><h1>Адаптация<span>.</span></h1></div>
      <p className="intro-copy">Ответы влияют на сложность следующего вопроса. Формулировки и источники меняет редактор.</p>
    </section>
    <div className="adaptive-layout">
      <section className="adaptive-profile">
        <div className="eyebrow">Целевая сложность</div>
        <h2>{adaptation.enabled ? LEVELS[adaptation.level] : 'По выпуску'}</h2>
        <div className="level-bars" aria-hidden="true">{[1, 2, 3].map(level => <span className={adaptation.enabled && level <= adaptation.level ? 'current' : ''} key={level} />)}</div>
        <div className="adaptive-stat"><span>Верных подряд</span><strong>{adaptation.streak} / 2</strong></div>
        <label className="toggle"><input type="checkbox" checked={adaptation.enabled} onChange={event =>
          mutate(current => ({ ...current, enabled: event.target.checked }), event.target.checked ? 'Адаптация включена.' : 'Адаптация отключена. Игра использует уровень выпуска.')} />
          <span>Учитывать ответы игрока</span></label>
        <p>Старт — средний уровень. Два верных ответа подряд повышают цель на один уровень, ошибка понижает на один.</p>
        <button className="button button--outline" onClick={() => setConfirm(value => !value)}>Сбросить параметры</button>
        {confirm && <div className="reset-confirm">
          <p>Уровень и история сигналов вернутся к начальным значениям.</p>
          <button className="button button--primary" onClick={() => mutate(newAdaptation, 'Адаптация сброшена.')}>Подтвердить сброс</button>
        </div>}
        {message && <p role="status">{message}</p>}
      </section>
      <section className="signal-log" aria-labelledby="signals-title">
        <div className="data-heading"><h2 id="signals-title">Сигналы</h2><span>Последние {adaptation.events.length}</span></div>
        {adaptation.events.length === 0 ? <div className="signal-empty">
          <h3>Пока нет ответов</h3><p>Сыграйте в любой выпуск. Здесь появятся ответ, сложность вопроса и новый целевой уровень.</p>
          <a className="button button--outline" href="#/library">К опросникам</a>
        </div> : <ol className="signals">
          {adaptation.events.map((event, index) => <li key={`${event.at}/${index}`}>
            <span className={`signal-token ${event.correct ? 'signal-token--correct' : ''}`}>{event.correct ? '+' : '−'}</span>
            <div><h3>{event.title}</h3><p>{event.reason}</p><div className="eyebrow">Сложность вопроса · {LEVELS[event.actual]}</div></div>
            <strong>{LEVELS[event.from]} → {LEVELS[event.to]}</strong>
          </li>)}
        </ol>}
      </section>
    </div>
  </Stage>;
}

export function Unavailable({ children }) {
  return <Stage className="container secondary-page">
    <Alert>{children}</Alert>
    <a className="button button--primary spaced" href="#/library">К опросникам</a>
  </Stage>;
}
