import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TOPICS } from './data.js';
import { assemble } from './engine.js';
import { updateStudio } from './store.js';
import { fetchMaterial, metricUrl } from './wikimedia.js';
import { Alert, digit, External, Media, number, period, Stage } from './ui.jsx';

const analytics = 'https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/examples/page-metrics.html';

function TopicRanking({ ranking, topic, select }) {
  const { snapshot, status, retry } = ranking;
  const ranked = [...TOPICS].sort((a, b) => (snapshot.values[b.id] ?? -1) - (snapshot.values[a.id] ?? -1));
  return <aside className="ranking" aria-labelledby="ranking-title">
    <div className="ranking-header">
      <div className="eyebrow"><span className="status-dot status-dot--on" /> Просмотры за 7 дней</div>
      <h2 id="ranking-title">Темы недели</h2>
      <p className="ranking-period">{period(snapshot)} <span>UTC</span></p>
    </div>
    <ol className="ranking-list">
      {ranked.map((item, index) => <li key={item.id}>
        <button className="rank-row" type="button" onClick={() => select(item.id)} aria-pressed={topic.id === item.id}>
          <span className="rank-number">{digit(index + 1)}</span>
          {item.images[0] && <span className={`rank-image rank-image--${item.id}`} aria-hidden="true"><img src={item.images[0].src} alt="" loading="lazy" /></span>}
          <span className="rank-name"><strong>{item.title}</strong><span>{item.category}</span></span>
          <span className="rank-views">{snapshot.values[item.id] == null ? '—' : number(snapshot.values[item.id])}</span>
        </button>
      </li>)}
    </ol>
    <div className="ranking-foot">
      <External url={analytics}>Как считаются просмотры</External>
      {status === 'loading' && <span role="status">Обновляем…</span>}
      {status === 'current' && <span>Wikimedia</span>}
      {status === 'error' && <button className="text-button" onClick={retry}>Обновить</button>}
    </div>
    {status === 'error' && <p className="ranking-note" role="status">Wikimedia недоступен. Показан сохранённый срез.</p>}
  </aside>;
}

function TopicFeature({ topic, ranking, open }) {
  const cover = topic.images.find(item => item.id === 'cover') || topic.images[0];
  const reduced = useReducedMotion();
  const views = ranking.snapshot.values[topic.id];
  return <article className={`feature feature--${topic.id}`}>
    <div className="feature-picture">
      <AnimatePresence mode="sync" initial={false}>
        <motion.div key={topic.id} className="feature-layer" initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.32 }}>
          <Media key={cover?.id} image={cover} className="feature-media" decorative eager />
        </motion.div>
      </AnimatePresence>
      <div className="feature-grid" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="feature-caption">
        <span className="category-tag">{topic.category}</span>
        <h2 className={topic.title.length > 12 ? 'feature-title feature-title--long' : 'feature-title'}>{topic.title}</h2>
      </div>
      {cover && <External className="photo-credit" url={cover.page}>Обложка</External>}
    </div>
    <div className="feature-base">
      <p>{topic.description}</p>
      <div className="feature-meta">
        <span className="metric-number">{views == null ? '—' : number(views)}</span>
        <External url={ranking.snapshot.start ? metricUrl(topic, ranking.snapshot) : analytics}>просмотров</External>
      </div>
      <button className="button button--primary" onClick={open}>Смотреть материалы</button>
    </div>
  </article>;
}

function MaterialDesk({ topic, ranking, existing, close, library }) {
  const [material, setMaterial] = useState({ status: 'idle' });
  const [generation, setGeneration] = useState({ status: 'idle' });
  const materialRequest = useRef(null);

  useEffect(() => () => materialRequest.current?.abort(), []);

  async function loadMaterial() {
    materialRequest.current?.abort();
    const controller = new AbortController();
    materialRequest.current = controller;
    const timeout = setTimeout(() => controller.abort('timeout'), 7000);
    setMaterial({ status: 'loading' });
    try {
      const current = await fetchMaterial(topic, controller.signal);
      if (!controller.signal.aborted) setMaterial({ status: 'ready', data: current });
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') {
        setMaterial({ status: 'error' });
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  async function generate() {
    if (generation.status === 'loading') return;
    setGeneration({ status: 'loading' });
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    try {
      const quizzes = assemble(topic);
      updateStudio(state => {
        if (Object.values(state.quizzes).some(quiz => quiz.topicId === topic.id)) return state;
        return { ...state, quizzes: { ...state.quizzes, ...Object.fromEntries(quizzes.map(quiz => [quiz.id, quiz])) } };
      });
      setGeneration({ status: 'done' });
      library();
    } catch (error) {
      setGeneration({ status: 'error', message: error.message });
    }
  }

  return <section className="desk" aria-labelledby="desk-title">
    <div className="desk-head">
      <div>
        <span className="eyebrow">Источники и генерация</span>
        <h2 id="desk-title" tabIndex="-1">Материалы</h2>
      </div>
      <button className="text-button" onClick={close}>Свернуть</button>
    </div>
    <div className="desk-grid">
      <div>
        <div className="data-heading"><h3>Факты</h3><span>{topic.sources.length} источника</span></div>
        {topic.sources.map(source => <article className="source-row" key={source.id}>
          <div className="eyebrow">{source.publisher}</div>
          <h4><External url={source.url}>{source.title}</External></h4>
          <p>{source.excerpt}</p>
        </article>)}
        <div className="live-source">
          {material.status === 'idle' && <button className="button button--outline" onClick={loadMaterial}>Загрузить вступление Википедии</button>}
          {material.status === 'loading' && <p role="status">Загружаем вступление Википедии…</p>}
          {material.status === 'error' && <Alert retry={loadMaterial}>Не удалось загрузить статью Википедии. Сохранённые материалы доступны выше.</Alert>}
          {material.status === 'ready' && <article className="source-row live-extract">
            <div className="eyebrow">Актуальное вступление · EN</div>
            <h4><External url={material.data.fullurl}>{material.data.title}</External></h4>
            <details><summary>Читать вступление</summary><p lang="en">{material.data.extract}</p></details>
          </article>}
        </div>
        <div className="data-heading data-heading--images"><h3>Изображения</h3><span>{topic.images.length}</span></div>
        <div className="media-strip">
          {topic.images.map(image => <figure key={image.id}>
            <Media image={image} />
            <figcaption><External url={image.page}>Оригинал</External><span>{image.credit} · {image.license}</span></figcaption>
          </figure>)}
        </div>
      </div>
      <aside className="generation-panel" aria-label="Сборка опросников">
        <span className="eyebrow">Выпуск / {topic.category}</span>
        <h3>{topic.title}</h3>
        <div className="recipe">
          <span><strong>{topic.facts.length}</strong><small>Проверяемых фактов</small></span>
          <span className="recipe-plus" aria-hidden="true">+</span>
          <span><strong>{topic.images.length}</strong><small>Изображений</small></span>
        </div>
        <p>Пять наборов правил выбирают факты, расставляют варианты ответа и прикрепляют ссылки. Каждый выпуск сохраняется как черновик.</p>
        <p>Место темы в списке определяют просмотры англоязычных статей за указанные семь дней среди пяти отслеживаемых тем. <External url={ranking.snapshot.start ? metricUrl(topic, ranking.snapshot) : analytics}>Данные по теме</External></p>
        {existing
          ? <button className="button button--primary" onClick={library}>Открыть выпуски</button>
          : <button className="button button--primary" onClick={generate} disabled={generation.status === 'loading'}>
            {generation.status === 'loading' ? 'Собираем опросники…' : 'Создать 5 опросников'}
          </button>}
        {generation.status === 'loading' && <p className="generation-progress" role="status">Проверяем факты и комплектуем выпуски.</p>}
        {generation.status === 'error' && <Alert retry={generate}>Сбой на этапе генерации. {generation.message}</Alert>}
      </aside>
    </div>
  </section>;
}

export function Topics({ route, state, ranking, go }) {
  const topic = TOPICS.find(item => item.id === route[1]) || TOPICS[0];
  const opened = route[2] === 'materials';
  const existing = Object.values(state.quizzes).some(quiz => quiz.topicId === topic.id);

  useEffect(() => {
    if (!opened) return;
    const request = requestAnimationFrame(() => {
      const heading = document.getElementById('desk-title');
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(request);
  }, [opened, topic.id]);

  return <Stage className="container topics-page">
    <section className="page-intro topic-intro">
      <div>
        <p className="eyebrow kicker"><span className="printer-rule" aria-hidden="true" /> Фабрика опросников</p>
        <h1>Пульс тем<span>.</span></h1>
      </div>
      <p className="intro-copy">Выберите тему, изучите источники и соберите пять викторин для своего выпуска.</p>
    </section>
    <section className="topic-layout" aria-label="Выбор темы">
      <TopicFeature topic={topic} ranking={ranking} open={() => go(`/topics/${topic.id}/materials`)} />
      <TopicRanking ranking={ranking} topic={topic} select={id => go(`/topics/${id}`, { keepScroll: true })} />
    </section>
    {opened && <MaterialDesk key={topic.id} topic={topic} ranking={ranking} existing={existing}
      close={() => go(`/topics/${topic.id}`)} library={() => go(`/library/${topic.id}`)} />}
  </Stage>;
}
