import { useEffect, useState } from 'react';
import { SNAPSHOT, TOPICS } from './data.js';

const api = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user';
const viewCacheKey = 'tirage-wikimedia-v1';

function utcDate(daysAgo) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function apiDate(date) {
  return date.replaceAll('-', '') + '00';
}

export function metricUrl(topic, snapshot) {
  return `${api}/${encodeURIComponent(topic.wiki.replaceAll(' ', '_'))}/daily/${apiDate(snapshot.start)}/${apiDate(snapshot.end)}`;
}

export async function fetchRanking(signal) {
  const dates = { start: utcDate(8), end: utcDate(2) };
  const pairs = await Promise.all(TOPICS.map(async topic => {
    const response = await fetch(metricUrl(topic, dates), { signal });
    if (!response.ok) throw new Error('Wikimedia не ответил на запрос рейтинга.');
    const { items } = await response.json();
    if (items?.length !== 7 || items.some(item => !Number.isFinite(item.views))) {
      throw new Error('Wikimedia ещё не опубликовал весь период.');
    }
    return [topic.id, items.reduce((total, item) => total + item.views, 0)];
  }));
  return { ...dates, values: Object.fromEntries(pairs), updated: Date.now() };
}

function readCache() {
  try {
    const saved = JSON.parse(localStorage.getItem(viewCacheKey));
    if (saved?.start && saved?.end && saved?.values) return saved;
  } catch {
    // Wikimedia remains usable without the browser cache.
  }
  return null;
}

export function useRanking() {
  const [snapshot, setSnapshot] = useState(() => readCache() || SNAPSHOT);
  const [status, setStatus] = useState('idle');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const cached = readCache();
    if (!attempt && cached?.start === utcDate(8) && Date.now() - cached.updated < 30 * 60 * 1000) {
      setStatus('current');
      return undefined;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), 7000);
    setStatus('loading');
    fetchRanking(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setSnapshot(result);
      setStatus('current');
      try { localStorage.setItem(viewCacheKey, JSON.stringify(result)); } catch {}
    }).catch(() => {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') setStatus('error');
    }).finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);
  return { snapshot, status, retry: () => setAttempt(count => count + 1) };
}

export async function fetchMaterial(topic, signal) {
  const params = new URLSearchParams({
    origin: '*', action: 'query', prop: 'extracts|info', inprop: 'url', exintro: '1',
    explaintext: '1', redirects: '1', format: 'json', formatversion: '2', titles: topic.wiki.replaceAll('_', ' '),
  });
  const result = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, { signal });
  if (!result.ok) throw new Error('Википедия не ответила на запрос.');
  const payload = await result.json();
  const material = payload.query?.pages?.[0];
  if (!material?.extract || !material.fullurl) throw new Error('Для этой статьи нет доступного вступления.');
  return material;
}
