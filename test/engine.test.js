import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { SNAPSHOT, TOPICS } from '../src/data.js';
import { advanceRun, assemble, learn, newAdaptation, recordAnswer, startRun } from '../src/engine.js';

const saturn = TOPICS[0];

test('every topic assembles five playable quizzes at all three starting levels', () => {
  for (const topic of TOPICS) {
    const quizzes = assemble(topic);
    assert.equal(quizzes.length, 5);
    assert.ok(SNAPSHOT.values[topic.id] > 0);
    for (const image of topic.images) assert.ok(existsSync(new URL(`../public${image.src}`, import.meta.url)));
    for (const quiz of quizzes) {
      for (const level of [1, 2, 3]) {
        let adaptation = { ...newAdaptation(), level };
        let run = startRun(quiz, adaptation);
        while (run.phase !== 'complete') {
          const question = quiz.questions.find(item => item.id === run.questionId);
          assert.equal(question.format, quiz.plan[run.answers.length]);
          assert.ok(topic.sources.some(source => source.id === question.sourceId));
          const selection = run.answers.length % 2 ? question.correct : (question.correct + 1) % question.options.length;
          ({ run, adaptation } = recordAnswer(run, adaptation, selection));
          run = advanceRun(run, adaptation);
        }
        assert.equal(new Set(run.answers.map(answer => answer.questionId)).size, quiz.plan.length);
        assert.equal(run.answers.filter(answer => answer.correct).length, Math.floor(quiz.plan.length / 2));
      }
    }
  }
});

test('missing photo facts stop the entire edition before it is saved', () => {
  const incomplete = { ...saturn, facts: saturn.facts.filter(fact => !fact.imageId) };
  assert.throws(() => assemble(incomplete), /Мало проверенных фактов/);
});

test('adaptation responds to errors and two correct answers, stays within bounds and respects the switch', () => {
  const answer = (adaptation, correct) => learn(adaptation, correct, 'Первый заход', 2);
  let profile = newAdaptation();
  profile = answer(profile, false);
  assert.equal(profile.level, 1);
  profile = answer(profile, false);
  assert.equal(profile.level, 1);
  profile = answer(profile, true);
  assert.equal(profile.level, 1);
  profile = answer(profile, true);
  assert.equal(profile.level, 2);
  for (let turn = 0; turn < 4; turn++) profile = answer(profile, true);
  assert.equal(profile.level, 3);
  assert.equal(profile.events.length, 8);
  const paused = { ...profile, enabled: false };
  assert.equal(answer(paused, false), paused);
});

test('a new run uses the edited question while a current run retains its question snapshot', () => {
  const quiz = assemble(saturn)[0];
  const profile = newAdaptation();
  const current = startRun(quiz, profile);
  const revised = {
    ...quiz, revision: 2,
    questions: quiz.questions.map(question => question.id === current.questionId
      ? { ...question, prompt: 'Уточнённая формулировка вопроса' }
      : question),
  };
  const next = startRun(revised, profile);
  assert.equal(current.questionId, next.questionId);
  assert.equal(next.quiz.questions.find(question => question.id === next.questionId).prompt, 'Уточнённая формулировка вопроса');
  assert.notEqual(current.quiz.questions.find(question => question.id === current.questionId).prompt, 'Уточнённая формулировка вопроса');
});
