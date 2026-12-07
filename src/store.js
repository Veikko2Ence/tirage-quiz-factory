import { useSyncExternalStore } from 'react';
import { newAdaptation } from './engine.js';

const key = 'tirage-v1';
const initial = () => ({ quizzes: {}, runs: {}, attempts: [], adaptation: newAdaptation() });

function read() {
  const raw = localStorage.getItem(key);
  if (!raw) return initial();
  const data = JSON.parse(raw);
  if (!data.quizzes || !data.runs || !Array.isArray(data.attempts) || !data.adaptation) {
    throw new Error('Не удалось прочитать данные приложения.');
  }
  return data;
}

let snapshot;
let issue = '';
try {
  snapshot = read();
} catch {
  snapshot = initial();
  issue = 'Хранилище браузера недоступно. Проверьте его настройки перед сохранением.';
}

const listeners = new Set();
const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function notify() {
  listeners.forEach(listener => listener());
}

window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  try {
    snapshot = read();
    notify();
  } catch {
    // Keep the last readable state open in this tab.
  }
});

export const useStudio = () => useSyncExternalStore(subscribe, () => snapshot);
export const storageIssue = issue;

export function updateStudio(transform) {
  let latest;
  try {
    latest = read();
  } catch {
    throw new Error('Хранилище браузера недоступно. Разрешите локальное сохранение и повторите.');
  }
  const next = transform(latest);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    throw new Error('Не удалось сохранить данные. Проверьте свободное место и настройки браузера.');
  }
  snapshot = next;
  notify();
  return next;
}
