export const LEVELS = { 1: 'Лёгкая', 2: 'Средняя', 3: 'Сложная' };

export const FORMATS = {
  text: 'Выбор ответа',
  image: 'По изображению',
  boolean: 'Верно / неверно',
};

const EDITIONS = [
  { id: 'basics', title: 'Первый заход', intro: 'Основные факты о теме.', plan: ['text', 'text', 'text', 'text'], groups: ['basics', 'details', 'history'], level: 1 },
  { id: 'frames', title: 'По кадрам', intro: 'Ответы ищите в изображениях.', plan: ['image', 'image', 'image'], groups: ['basics', 'details', 'history'], level: 2 },
  { id: 'details', title: 'Глубже темы', intro: 'История и детали для тех, кто хочет разобраться.', plan: ['text', 'text', 'text', 'text'], groups: ['history', 'details', 'basics'], level: 3 },
  { id: 'vouch', title: 'Факт-чек', intro: 'Решите, верно ли утверждение.', plan: ['boolean', 'boolean', 'boolean', 'boolean'], groups: ['details', 'basics', 'history'], level: 2 },
  { id: 'mix', title: 'Полный тираж', intro: 'Изображения, факты и вопросы на выбор.', plan: ['text', 'image', 'boolean', 'text', 'image'], groups: ['details', 'history', 'basics'], level: 2 },
];

export function newAdaptation() {
  return { enabled: true, level: 2, streak: 0, events: [] };
}

function optionsFor(fact, index) {
  const offset = index % 4;
  const options = [...fact.distractors.slice(0, 3)];
  options.splice(offset, 0, fact.answer);
  return { options, correct: offset };
}

function makeQuestion(fact, format, index, topic) {
  const base = {
    id: `${format}/${fact.id}`, factId: fact.id, level: fact.level, format,
    group: fact.group, sourceId: fact.sourceId, explanation: fact.explanation,
    evidence: fact.explanation, updatedAt: null,
  };
  if (format === 'boolean') {
    const truthful = index % 2 === 0;
    const candidate = truthful ? fact.answer : fact.distractors[index % fact.distractors.length];
    return {
      ...base, prompt: fact.statement && truthful
        ? fact.statement
        : `«${candidate}» — правильный ответ на вопрос «${fact.prompt}».`,
      options: ['Верно', 'Неверно'], correct: Number(!truthful),
    };
  }
  const image = format === 'image' ? topic.images.find(item => item.id === fact.imageId) : null;
  return { ...base, prompt: fact.prompt, ...optionsFor(fact, index), image };
}

function validateTopic(topic) {
  const sourceIds = new Set(topic.sources.map(source => source.id));
  const imageIds = new Set(topic.images.map(image => image.id));
  const factIds = new Set(topic.facts.map(fact => fact.id));
  if (factIds.size !== topic.facts.length || topic.facts.some(fact =>
    !fact.prompt || !fact.answer || !fact.explanation || !sourceIds.has(fact.sourceId)
    || ![1, 2, 3].includes(fact.level)
    || fact.distractors.length < 3 || new Set([fact.answer, ...fact.distractors.slice(0, 3)]).size < 4
    || (fact.imageId && !imageIds.has(fact.imageId))
  )) {
    throw new Error('В источниках есть факт с неполной атрибуцией или вариантами ответа.');
  }
}

export function assemble(topic) {
  validateTopic(topic);
  const createdAt = new Date().toISOString();
  return EDITIONS.map((edition, index) => {
    const facts = [...topic.facts].sort((a, b) => edition.groups.indexOf(a.group) - edition.groups.indexOf(b.group)
      || Math.abs(a.level - edition.level) - Math.abs(b.level - edition.level));
    const questions = [];
    for (const format of new Set(edition.plan)) {
      const pool = format === 'image' ? facts.filter(fact => fact.imageId) : facts.filter(fact => !fact.imageId);
      if (pool.length < edition.plan.filter(slot => slot === format).length) {
        throw new Error(`Мало проверенных фактов для выпуска «${edition.title}».`);
      }
      questions.push(...pool.map((fact, position) => makeQuestion(fact, format, index + position, topic)));
    }
    return {
      id: `${topic.id}.${edition.id}`, topicId: topic.id, title: edition.title,
      intro: edition.intro, plan: edition.plan, order: index + 1, level: edition.level,
      status: 'draft', revision: 1, questions, createdAt, updatedAt: createdAt,
    };
  });
}

export function nextQuestion(quiz, answers, aim) {
  const format = quiz.plan[answers.length];
  const asked = new Set(answers.map(answer => answer.questionId));
  const facts = new Set(answers.map(answer => answer.factId));
  const remaining = quiz.questions.filter(question => question.format === format && !asked.has(question.id));
  const distinct = remaining.filter(question => !facts.has(question.factId));
  return (distinct.length ? distinct : remaining)
    .reduce((best, question) => !best || Math.abs(question.level - aim) < Math.abs(best.level - aim) ? question : best, null);
}

export function learn(adaptation, correct, title, actual) {
  if (!adaptation.enabled) return adaptation;

  const streak = correct ? adaptation.streak + 1 : 0;
  let level = adaptation.level;
  let reason = 'Верный ответ. Для повышения сложности нужна серия из двух.';
  if (!correct) {
    level = Math.max(1, level - 1);
    reason = level === adaptation.level ? 'Ошибка на начальном уровне.' : 'Ошибка снизила целевую сложность на один уровень.';
  } else if (streak >= 2) {
    level = Math.min(3, level + 1);
    reason = level === adaptation.level ? 'Два верных ответа на максимальном уровне.' : 'Два верных ответа подряд повысили целевую сложность.';
  }
  const event = { at: new Date().toISOString(), title, correct, actual, from: adaptation.level, to: level, reason };
  return { ...adaptation, level, streak: streak >= 2 ? 0 : streak, events: [event, ...adaptation.events].slice(0, 24) };
}

export function startRun(quiz, adaptation) {
  const target = adaptation.enabled ? adaptation.level : quiz.level;
  const question = nextQuestion(quiz, [], target);
  if (!question) throw new Error('В этом выпуске пока нет вопросов.');
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    quiz, startedAt: new Date().toISOString(), answers: [], questionId: question.id, target, phase: 'asking',
  };
}

export function recordAnswer(run, adaptation, selection) {
  if (run.phase !== 'asking') return { run, adaptation };
  const question = run.quiz.questions.find(item => item.id === run.questionId);
  if (!question || !Number.isInteger(selection) || question.options[selection] === undefined) {
    throw new Error('Выберите один из предложенных вариантов.');
  }
  const correct = selection === question.correct;
  const next = learn(adaptation, correct, run.quiz.title, question.level);
  const answer = {
    questionId: question.id, factId: question.factId, selection, correct, target: run.target,
    actual: question.level, nextTarget: next.enabled ? next.level : run.quiz.level,
    adaptationEnabled: next.enabled,
  };
  return { run: { ...run, answers: [...run.answers, answer], phase: 'feedback' }, adaptation: next };
}

export function advanceRun(run, adaptation) {
  if (run.phase !== 'feedback') return run;
  if (run.answers.length >= run.quiz.plan.length) {
    return { ...run, phase: 'complete', completedAt: new Date().toISOString() };
  }
  const target = adaptation.enabled ? adaptation.level : run.quiz.level;
  const question = nextQuestion(run.quiz, run.answers, target);
  if (!question) throw new Error('Не удалось подобрать следующий вопрос.');
  return { ...run, target, questionId: question.id, phase: 'asking' };
}
